import ARKit
import Combine
import Observation
import RealityKit
import TownLensKit
import UIKit

/// Owns the ARView and the model's entities. On a device it tracks the world and places the model on a table;
/// where AR isn't available (the Simulator) it shows the same model under a virtual camera you can orbit.
@MainActor
@Observable
final class ARController: NSObject, ARSessionDelegate {
    enum Skin: Hashable { case photo, cover, relief }
    enum WaterMode: Hashable { case month, level }

    let store: DataStore
    let months: [TimeFrame]
    @ObservationIgnored private(set) var arView: ARView!
    @ObservationIgnored private var model: TerrainModel?
    @ObservationIgnored private let root = Entity()
    @ObservationIgnored private var anchor: AnchorEntity?
    @ObservationIgnored private var ground: ModelEntity?
    @ObservationIgnored private var water: ModelEntity?
    @ObservationIgnored private var groundMats: [RealityKit.Material] = []
    @ObservationIgnored private var waterMat: RealityKit.Material?
    @ObservationIgnored private var waterCache: [String: MeshResource] = [:]
    @ObservationIgnored private var orbit: (yaw: Float, pitch: Float, dist: Float) = (0.45, 0.8, 0.78)
    @ObservationIgnored private var camera: PerspectiveCamera?

    let isAR: Bool
    var placed = false
    var loading = true
    var monthIndex: Int { didSet { if monthIndex != oldValue { updateWater() } } }
    var mode: WaterMode = .month { didSet { if mode != oldValue { updateWater() } } }
    var levelDelta: Float = 0 { didSet { if levelDelta != oldValue { updateWater() } } }
    var cutOn = false { didSet { if cutOn != oldValue { rebuildGround(); updateWater(force: true) } } }
    var cut: Float = 0.55 { didSet { if cutOn && cut != oldValue { scheduleCut() } } }
    var skin: Skin = .photo { didSet { if skin != oldValue { applySkin() } } }
    var levelHa = 0
    @ObservationIgnored private var cutTask: Task<Void, Never>?

    init(store: DataStore) {
        self.store = store
        months = store.monthFrames
        monthIndex = max(0, store.monthFrames.count - 1)
        #if targetEnvironment(simulator)
        isAR = false
        #else
        isAR = ARWorldTrackingConfiguration.isSupported && !ProcessInfo.processInfo.arguments.contains("-noAR")
        #endif
        super.init()
    }

    func makeView() -> ARView {
        if let arView { return arView }
        let v = ARView(frame: .zero, cameraMode: isAR ? .ar : .nonAR, automaticallyConfigureSession: false)
        arView = v
        v.accessibilityIdentifier = "arView"
        v.renderOptions.insert(.disableMotionBlur)
        if isAR {
            let cfg = ARWorldTrackingConfiguration()
            cfg.planeDetection = [.horizontal]
            cfg.environmentTexturing = .automatic
            // LiDAR: real objects (a hand, a cup) hide the model
            if ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh) {
                cfg.sceneReconstruction = .mesh
                v.environment.sceneUnderstanding.options.insert(.occlusion)
            }
            if ARWorldTrackingConfiguration.supportsFrameSemantics(.personSegmentationWithDepth) {
                cfg.frameSemantics.insert(.personSegmentationWithDepth)
            }
            v.session.delegate = self
            v.session.run(cfg)
            let coach = ARCoachingOverlayView()
            coach.session = v.session
            coach.goal = .horizontalPlane
            coach.activatesAutomatically = true
            coach.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            v.addSubview(coach)
            v.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tap(_:))))
        } else {
            v.environment.background = .color(UIColor(red: 0xF1/255, green: 0xEC/255, blue: 0xE0/255, alpha: 1))
            let a = AnchorEntity(world: .zero)
            v.scene.addAnchor(a)
            anchor = a
            a.addChild(root)
            let cam = PerspectiveCamera()
            cam.camera.fieldOfViewInDegrees = 40
            a.addChild(cam)
            camera = cam
            let light = DirectionalLight()
            light.light.intensity = 3000
            light.look(at: .zero, from: [0.4, 0.8, 0.3], relativeTo: nil)
            a.addChild(light)
            updateCamera()
            v.addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(pan(_:))))
            v.addGestureRecognizer(UIPinchGestureRecognizer(target: self, action: #selector(pinch(_:))))
            placed = true
        }
        load()
        return v
    }

    func pause() { if isAR { arView?.session.pause() } }

    private func load() {
        let store = self.store
        Task.detached(priority: .userInitiated) {
            guard let g = store.grids() else { return }
            let m = TerrainModel(g: g)
            let tex = TerrainModel.coverTexture(store.root.appendingPathComponent("landcover.png"))
            let photo = TerrainModel.photoTexture(store.root.appendingPathComponent("basemap.jpg"))
            await MainActor.run { self.build(m, tex, photo) }
        }
    }

    private func build(_ m: TerrainModel, _ tex: CGImage?, _ photoImg: CGImage?) {
        model = m
        var cover = PhysicallyBasedMaterial()
        if let tex, let t = try? TextureResource(image: tex, options: .init(semantic: .color)) {
            cover.baseColor = .init(texture: .init(t))
        } else {
            cover.baseColor = .init(tint: .init(white: 0.5, alpha: 1))
        }
        cover.roughness = .init(floatLiteral: 1)
        cover.metallic = .init(floatLiteral: 0)
        var photo = PhysicallyBasedMaterial()
        if let photoImg, let t = try? TextureResource(image: photoImg, options: .init(semantic: .color)) {
            photo.baseColor = .init(texture: .init(t))
        }
        photo.roughness = .init(floatLiteral: 1)
        var relief = PhysicallyBasedMaterial()
        relief.baseColor = .init(tint: UIColor(red: 0.80, green: 0.78, blue: 0.72, alpha: 1))
        relief.roughness = .init(floatLiteral: 1)
        var wall = PhysicallyBasedMaterial()
        wall.baseColor = .init(tint: UIColor(red: 0.20, green: 0.16, blue: 0.12, alpha: 1))
        wall.roughness = .init(floatLiteral: 1)
        groundMats = [cover, wall]
        reliefMats = [relief, wall]
        photoMats = [photo, wall]
        var w = PhysicallyBasedMaterial()
        w.baseColor = .init(tint: UIColor(red: 47 / 255, green: 138 / 255, blue: 214 / 255, alpha: 1))
        w.roughness = .init(floatLiteral: 0.15)
        w.metallic = .init(floatLiteral: 0)
        w.blending = .transparent(opacity: 0.82)
        waterMat = w
        rebuildGround()
        updateWater(force: true)
        loading = false
    }

    @ObservationIgnored private var reliefMats: [RealityKit.Material] = []
    @ObservationIgnored private var photoMats: [RealityKit.Material] = []

    private var mats: [RealityKit.Material] {
        switch skin {
        case .photo: photoMats
        case .cover: groundMats
        case .relief: reliefMats
        }
    }

    private var cutColumn: Int? {
        guard cutOn, let m = model else { return nil }
        return max(2, min(m.w - 1, Int(cut * Float(m.w - 1))))
    }

    private func rebuildGround() {
        guard let m = model, let mesh = try? m.terrainMesh(cut: cutColumn) else { return }
        if let ground {
            ground.model?.mesh = mesh
        } else {
            let e = ModelEntity(mesh: mesh, materials: mats)
            e.generateCollisionShapes(recursive: false)
            root.addChild(e)
            ground = e
        }
    }

    private func applySkin() {
        ground?.model?.materials = mats
    }

    private func scheduleCut() {
        cutTask?.cancel()
        cutTask = Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(40))
            guard !Task.isCancelled else { return }
            rebuildGround()
            updateWater(force: true)
        }
    }

    private func updateWater(force: Bool = false) {
        guard let m = model, let waterMat else { return }
        let cut = cutColumn
        var mesh: MeshResource?
        switch mode {
        case .month:
            guard months.indices.contains(monthIndex), let png = months[monthIndex].png else { return }
            let key = "\(png)-\(cut ?? -1)"
            if let c = waterCache[key] { mesh = c } else if let map = store.waterMap(png) {
                mesh = try? m.waterMesh(map: map, cut: cut)
                if let mesh, cut == nil { waterCache[key] = mesh }
            }
        case .level:
            mesh = try? m.levelMesh(deltaM: levelDelta, cut: cut)
            levelHa = m.levelHa(deltaM: levelDelta)
        }
        if let mesh {
            if let water {
                water.model?.mesh = mesh
                water.isEnabled = true
            } else {
                let e = ModelEntity(mesh: mesh, materials: [waterMat])
                root.addChild(e)
                water = e
            }
        } else {
            water?.isEnabled = false
        }
    }

    // MARK: AR placement

    @objc private func tap(_ g: UITapGestureRecognizer) {
        guard let v = arView else { return }
        let p = g.location(in: v)
        guard let hit = v.raycast(from: p, allowing: .estimatedPlane, alignment: .horizontal).first else { return }
        place(at: hit.worldTransform)
    }

    private func place(at t: simd_float4x4) {
        guard let v = arView else { return }
        anchor?.removeFromParent()
        let a = AnchorEntity(world: t)
        // face the model towards the viewer
        if let cam = v.session.currentFrame?.camera.transform {
            let dir = SIMD3<Float>(cam.columns.3.x - t.columns.3.x, 0, cam.columns.3.z - t.columns.3.z)
            let yaw = atan2(dir.x, dir.z)
            root.orientation = simd_quatf(angle: yaw, axis: [0, 1, 0])
        }
        a.addChild(root)
        v.scene.addAnchor(a)
        anchor = a
        if let ground { v.installGestures([.rotation, .scale], for: ground) }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        placed = true
    }

    func reset() {
        guard isAR else { orbit = (0.45, 0.8, 0.78); updateCamera(); return }
        anchor?.removeFromParent()
        anchor = nil
        placed = false
    }

    // MARK: preview camera (no AR)

    @objc private func pan(_ g: UIPanGestureRecognizer) {
        let d = g.translation(in: g.view)
        g.setTranslation(.zero, in: g.view)
        orbit.yaw -= Float(d.x) * 0.008
        orbit.pitch = max(0.2, min(1.45, orbit.pitch + Float(d.y) * 0.006))
        updateCamera()
    }

    @objc private func pinch(_ g: UIPinchGestureRecognizer) {
        orbit.dist = max(0.18, min(1.4, orbit.dist / Float(g.scale)))
        g.scale = 1
        updateCamera()
    }

    private func updateCamera() {
        guard let camera else { return }
        let p = SIMD3<Float>(orbit.dist * cos(orbit.pitch) * sin(orbit.yaw), orbit.dist * sin(orbit.pitch), orbit.dist * cos(orbit.pitch) * cos(orbit.yaw))
        camera.look(at: [0, 0.01, 0], from: p, relativeTo: nil)
    }
}
