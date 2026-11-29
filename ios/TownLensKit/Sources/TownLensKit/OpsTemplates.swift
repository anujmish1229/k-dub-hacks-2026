import Foundation

// What each job is: the questions the person on the ground answers and what the report records.
// A port of TEMPLATES and the names in web/src/ops/model.ts; keep the two in step.

public struct OpsChoice: Sendable, Hashable {
    public let v: String
    public let label: Bi
}

public struct OpsMeasure: Sendable, Hashable {
    public enum Kind: Sendable, Hashable {
        case number(unit: String)
        case choice([OpsChoice])
    }
    public let key: String
    public let label: Bi
    public let kind: Kind
}

public struct OpsTemplate: Sendable {
    public let name: Bi
    public let scope: [Bi]
    public let access: String
    public let onSiteH: Double
    public let materials: [OpsMaterial]
    public let measures: [OpsMeasure]

    public static func `for`(_ type: String) -> OpsTemplate { all[type] ?? all["other"] ?? other }

    public static let types = ["ground_check", "water_test", "verify_report", "road_check", "channel_clear", "repair", "other"]

    private static let si = Bi("Sí", "Yes")
    private static let no = Bi("No", "No")
    private static let unsure = Bi("No está claro", "Unclear")
    private static func yesNo(_ third: Bi? = nil) -> [OpsChoice] {
        [OpsChoice(v: "yes", label: si), OpsChoice(v: "no", label: no)] + (third.map { [OpsChoice(v: "unsure", label: $0)] } ?? [])
    }
    private static let water = OpsMeasure(key: "water", label: Bi("Agua en el punto", "Water at the spot"), kind: .choice([
        OpsChoice(v: "open", label: Bi("Agua abierta", "Open water")),
        OpsChoice(v: "veg", label: Bi("Agua bajo plantas", "Water under plants")),
        OpsChoice(v: "dry", label: Bi("Seco", "Dry")),
    ]))
    private static let other = OpsTemplate(name: Bi("Otro trabajo", "Other job"), scope: [Bi("Lo que pida la coordinación.", "What the office asks.")],
                                           access: "road", onSiteH: 1, materials: [], measures: [])

    public static let all: [String: OpsTemplate] = [
        "ground_check": OpsTemplate(
            name: Bi("Revisión en el terreno", "Ground check"),
            scope: [
                Bi("¿Hay un canal o zanja nueva? Anote el ancho aproximado.", "Is there a new canal or ditch? Note its rough width."),
                Bi("¿Sale agua del humedal por ahí?", "Is water leaving the wetland there?"),
                Bi("Fotos desde tres puntos, con la ubicación.", "Photos from three points, with the location."),
                Bi("Solo lo que se ve: no nombre a nadie.", "Only what you see: don't name anyone."),
            ],
            access: "boat", onSiteH: 1.5,
            materials: [OpsMaterial(id: "gps", qty: 1), OpsMaterial(id: "lifejacket", qty: 2)],
            measures: [
                OpsMeasure(key: "ditch", label: Bi("Canal o zanja nueva", "New canal or ditch"), kind: .choice(yesNo(unsure))),
                OpsMeasure(key: "widthM", label: Bi("Ancho aproximado", "Rough width"), kind: .number(unit: "m")),
                OpsMeasure(key: "flowing", label: Bi("Sale agua", "Water leaving"), kind: .choice(yesNo(unsure))),
                water,
            ]),
        "water_test": OpsTemplate(
            name: Bi("Prueba de agua potable", "Drinking-water test"),
            scope: [
                Bi("Tome la muestra en el grifo o pozo que usa la familia.", "Sample the tap or well the family uses."),
                Bi("Mida el cloro libre y la turbidez ahí mismo.", "Measure free chlorine and turbidity on the spot."),
                Bi("Coliformes: muestra en la hielera, al laboratorio en 24 horas.", "Coliforms: sample in the cooler, to the lab within 24 hours."),
                Bi("Anote si llovió fuerte en las últimas 24 horas.", "Note whether it rained hard in the last 24 hours."),
            ],
            access: "road", onSiteH: 1,
            materials: [OpsMaterial(id: "coliform", qty: 1), OpsMaterial(id: "chlorine", qty: 2), OpsMaterial(id: "bottle", qty: 2), OpsMaterial(id: "cooler", qty: 1)],
            measures: [
                OpsMeasure(key: "chlorine", label: Bi("Cloro libre", "Free chlorine"), kind: .number(unit: "mg/L")),
                OpsMeasure(key: "turbidity", label: Bi("Turbidez", "Turbidity"), kind: .number(unit: "NTU")),
                OpsMeasure(key: "sent", label: Bi("Muestra enviada al laboratorio", "Sample sent to the lab"), kind: .choice(yesNo())),
                OpsMeasure(key: "rain", label: Bi("Lluvia fuerte en 24 h", "Heavy rain in 24 h"), kind: .choice(yesNo())),
            ]),
        "verify_report": OpsTemplate(
            name: Bi("Verificar un reporte", "Verify a report"),
            scope: [
                Bi("¿Ve lo mismo que reportó el vecino?", "Do you see what the neighbour reported?"),
                Bi("¿Hay agua en el punto? Abierta, bajo plantas o seco.", "Is there water at the spot? Open, under plants or dry."),
                Bi("Una foto desde el mismo punto.", "One photo from the same spot."),
            ],
            access: "foot", onSiteH: 0.75,
            materials: [OpsMaterial(id: "gps", qty: 1)],
            measures: [
                OpsMeasure(key: "same", label: Bi("Coincide con el reporte", "Matches the report"), kind: .choice(yesNo(Bi("En parte", "Partly")))),
                water,
            ]),
        "road_check": OpsTemplate(
            name: Bi("Revisar un camino", "Road check"),
            scope: [
                Bi("¿Se puede pasar? En carro, en moto o a pie.", "Can you get through? By car, motorbike or on foot."),
                Bi("Marque dónde empieza y dónde termina el agua.", "Mark where the water starts and ends."),
                Bi("No cruce agua que corre.", "Don't cross moving water."),
            ],
            access: "road", onSiteH: 0.75, materials: [],
            measures: [
                OpsMeasure(key: "passable", label: Bi("Se puede pasar", "Passable"), kind: .choice([
                    OpsChoice(v: "car", label: Bi("En carro", "By car")),
                    OpsChoice(v: "moto", label: Bi("Solo moto", "Motorbike only")),
                    OpsChoice(v: "foot", label: Bi("Solo a pie", "On foot only")),
                    OpsChoice(v: "none", label: Bi("No se puede", "Not at all")),
                ])),
            ]),
        "channel_clear": OpsTemplate(
            name: Bi("Despejar un caño", "Clear a channel"),
            scope: [
                Bi("¿Qué bloquea el caño? Jacinto de agua, un árbol o sedimento.", "What blocks the channel? Water hyacinth, a tree or silt."),
                Bi("Despeje solo a mano o con motosierra: nada de maquinaria en el refugio.", "Clear by hand or chainsaw only: no machinery in the refuge."),
                Bi("Foto antes y después.", "A photo before and after."),
            ],
            access: "boat", onSiteH: 3,
            materials: [OpsMaterial(id: "lifejacket", qty: 2)],
            measures: [
                OpsMeasure(key: "blocker", label: Bi("Qué lo bloquea", "What blocks it"), kind: .choice([
                    OpsChoice(v: "hyacinth", label: Bi("Jacinto de agua", "Water hyacinth")),
                    OpsChoice(v: "tree", label: Bi("Árbol caído", "Fallen tree")),
                    OpsChoice(v: "silt", label: Bi("Sedimento", "Silt")),
                ])),
                OpsMeasure(key: "cleared", label: Bi("Despejado", "Cleared"), kind: .choice(yesNo(Bi("En parte", "Partly")))),
            ]),
        "repair": OpsTemplate(
            name: Bi("Reparación de la ASADA", "ASADA repair"),
            scope: [
                Bi("Ubique la fuga o el daño.", "Find the leak or the damage."),
                Bi("Cierre la válvula del sector y avise a las familias.", "Close the sector's valve and tell the families."),
                Bi("Anote los materiales usados.", "Note the materials used."),
            ],
            access: "road", onSiteH: 2.5, materials: [],
            measures: [OpsMeasure(key: "fixed", label: Bi("Reparado", "Fixed"), kind: .choice(yesNo(Bi("Temporal", "Temporary"))))]),
        "other": other,
    ]
}

/// The names the crew sees (STAGE_NAME, ACCESS_NAME, CREW_STATUS_NAME, PRIORITY_NAME, REQUEST_NAME).
public enum OpsNames {
    public static let stage: [String: Bi] = [
        "draft": Bi("Por aprobar", "To approve"),
        "open": Bi("Sin asignar", "Unassigned"),
        "offered": Bi("Ofrecido", "Offered"),
        "scheduled": Bi("Programado", "Scheduled"),
        "in_progress": Bi("En el campo", "In the field"),
        "done": Bi("Por revisar", "To review"),
        "verified": Bi("Cerrado", "Closed"),
        "cancelled": Bi("Cancelado", "Cancelled"),
    ]
    public static let access: [String: Bi] = [
        "boat": Bi("En lancha", "By boat"),
        "road": Bi("Por camino", "By road"),
        "foot": Bi("A pie", "On foot"),
    ]
    public static let crewStatus: [String: Bi] = [
        "available": Bi("Disponible", "Available"),
        "en_route": Bi("En camino", "On the way"),
        "on_site": Bi("En el sitio", "On site"),
        "off": Bi("Libre hoy", "Off today"),
    ]
    public static let priority: [String: Bi] = [
        "low": Bi("Baja", "Low"),
        "normal": Bi("Normal", "Normal"),
        "high": Bi("Alta", "High"),
        "urgent": Bi("Urgente", "Urgent"),
    ]
    public static let outcome: [(v: String, label: Bi)] = [
        ("confirmed", Bi("Sí, lo vi", "Yes, I saw it")),
        ("not_confirmed", Bi("No se confirmó", "Not confirmed")),
        ("needs_follow_up", Bi("Hay que volver", "Needs another visit")),
    ]
    public static let requestKinds = ["water_down", "channel_blocked", "road_flooded", "dead_fish", "new_ditch", "water_quality", "wildlife", "other"]
    public static let request: [String: Bi] = [
        "water_down": Bi("El agua bajó mucho", "The water dropped a lot"),
        "channel_blocked": Bi("Caño bloqueado", "Channel blocked"),
        "road_flooded": Bi("Camino inundado", "Road flooded"),
        "dead_fish": Bi("Peces muertos", "Dead fish"),
        "new_ditch": Bi("Zanja o canal nuevo", "New ditch or canal"),
        "water_quality": Bi("El agua de la casa se ve o sabe mal", "Tap water looks or tastes wrong"),
        "wildlife": Bi("Animales en problemas", "Animals in trouble"),
        "other": Bi("Otra cosa", "Something else"),
    ]

    /// The request a field check becomes when a resident sends it to the office.
    public static func requestKind(for observation: FieldObservation) -> String {
        switch observation {
        case .dry: "water_down"
        case .canal: "new_ditch"
        case .water, .fire, .pollution: "other"
        }
    }
}
