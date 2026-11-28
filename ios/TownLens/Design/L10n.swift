import SwiftUI

/// Spanish first for residents; follows the phone's language, with a switch in Settings.
enum Lang: String, CaseIterable, Sendable {
    case es, en

    static var system: Lang {
        (Locale.preferredLanguages.first ?? "en").hasPrefix("es") ? .es : .en
    }

    var locale: Locale { Locale(identifier: self == .es ? "es-CR" : "en-US") }
    var voice: String { self == .es ? "es-MX" : "en-US" }
}

private struct LangKey: EnvironmentKey { static let defaultValue: Lang = .system }
extension EnvironmentValues {
    var lang: Lang {
        get { self[LangKey.self] }
        set { self[LangKey.self] = newValue }
    }
}

struct Tr: Sendable {
    let es: String
    let en: String
    func `in`(_ l: Lang) -> String { l == .es ? es : en }
    func callAsFunction(_ l: Lang, _ args: [String: String]) -> String {
        var s = self.in(l)
        for (k, v) in args { s = s.replacingOccurrences(of: "{\(k)}", with: v) }
        return s
    }
}

private func t(_ es: String, _ en: String) -> Tr { Tr(es: es, en: en) }

enum L {
    // shared with the website (web/src/i18n.ts)
    static let place = t("Caño Negro, Los Chiles, Costa Rica", "Caño Negro, Los Chiles, Costa Rica")
    static let sampleBadge = t("Datos de ejemplo", "Sample data")
    static let record = t("Acta", "Record")
    static let ascending = t("ascendente", "ascending")
    static let descending = t("descendente", "descending")
    static let radarTrack = t("Radar NISAR, órbita", "NISAR radar, track")
    static let vsNormal = t("de agua respecto a lo normal para esta fecha", "water compared with normal for this date")
    static let vsNormalOpen = t("de agua abierta respecto a lo normal para este mes", "open water compared with normal for this month")
    static let verdictDrier = t("El humedal está más seco de lo normal.", "The wetland is drier than normal.")
    static let verdictNormal = t("El humedal está dentro de lo normal.", "The wetland is within its normal range.")
    static let verdictWetter = t("El humedal tiene más agua de lo normal.", "The wetland has more water than normal.")
    static let openWater = t("Agua abierta", "Open water")
    static let vegWater = t("Agua bajo vegetación", "Water under vegetation")
    static let normalRange = t("Rango normal", "Normal range")
    static let sincePrev = t("Desde la pasada anterior", "Since the previous pass")
    static let jrcEver = t("Con agua alguna vez, 1984 a 2021", "Ever wet, 1984 to 2021")
    static let validation = t("Acuerdo con NASA OPERA", "Agreement with NASA OPERA")
    static let pending = t("pendiente de procesar", "not processed yet")
    static let noCheck = t("sin mapa OPERA útil en ±3 días", "no usable OPERA map within 3 days")
    static let flags = t("Posible drenaje", "Possible drainage")
    static let verify = t("Requiere verificación en campo", "Needs checking on the ground")
    static let sampleFlag = t("Ejemplo, no es un hallazgo real", "Example, not a real finding")
    static let sourcesLimits = t("Fuentes y límites", "Sources and limits")
    static let sources = t("Fuentes", "Sources")
    static let limits = t("Límites", "Limits")
    static let limitDepth = t("El radar no mide la profundidad.", "Radar does not measure depth.")
    static let limitDrain = t("“Posible drenaje” no es una prueba.", "“Possible drainage” is not proof.")
    static let limitGap = t("Unos 6 días entre pasadas.", "About 6 days between passes.")
    static let limitTruth = t("OPERA es otro satélite, no observación en campo.", "OPERA is another satellite, not ground truth.")
    static let measuredNote = t("Medido con NISAR. Lo normal sale de NASA OPERA, agosto de 2024 a 2025.", "Measured with NISAR. Normal comes from NASA OPERA, August 2024 to 2025.")
    static let sampleNote = t("Las fechas de las pasadas son reales (NASA CMR). Las áreas de agua son de ejemplo hasta procesar el radar.", "Pass dates are real (NASA CMR). Water areas are sample values until the radar is processed.")
    static let close = t("Cerrar", "Close")
    static let footnote = t("Guía de planificación. El radar no mide la profundidad.", "Planning aid only. Radar does not measure depth.")

    // tabs
    static let tabStatus = t("Estado", "Status")
    static let tabMap = t("Mapa", "Map")
    static let tabCheck = t("Revisar", "Check")
    static let tabAR = t("Maqueta", "Table")

    // status
    static let readAloud = t("Leer en voz alta", "Read aloud")
    static let stopReading = t("Detener", "Stop")
    static let report = t("Generar informe", "Create report")
    static let settings = t("Ajustes", "Settings")
    static let passes = t("Pasadas del radar NISAR sobre la laguna", "NISAR radar passes over the lagoon")
    static let spokenSummary = t(
        "Caño Negro, {date}. El agua abierta está {pct} por ciento {dir} de lo normal para este mes. {verdict} {delta}",
        "Caño Negro, {date}. Open water is {pct} percent {dir} normal for this month. {verdict} {delta}")
    static let spokenBelow = t("por debajo", "below")
    static let spokenAbove = t("por encima", "above")
    static let spokenDelta = t("Desde la pasada del {date}, el humedal {verb} {ha} hectáreas.", "Since the pass on {date}, the wetland {verb} {ha} hectares.")
    static let lost = t("perdió", "lost")
    static let gained = t("ganó", "gained")

    // map
    static let hereTitle = t("¿Hay agua aquí?", "Is there water here?")
    static let hereOpen = t("Agua abierta", "Open water")
    static let hereVeg = t("Agua bajo vegetación", "Water under vegetation")
    static let hereDry = t("Sin agua detectada", "No water detected")
    static let hereDrained = t("Posible drenaje", "Possible drainage")
    static let hereOutside = t("Fuera del mapa del radar", "Outside the radar map")
    static let confidence = t("Confianza", "Confidence")
    static let high = t("alta", "high")
    static let medium = t("media", "medium")
    static let low = t("baja", "low")
    static let rDark = t("Eco del radar muy oscuro (superficie de agua lisa)", "Very dark radar echo (smooth water surface)")
    static let rBright = t("Eco brillante: el agua rebota en tallos y troncos", "Bright echo: water bouncing off stems and trunks")
    static let rNormalWet = t("Normalmente con agua en noviembre, según OPERA, agosto de 2024 a 2025", "Normally wet in November according to OPERA, August 2024 to 2025")
    static let rCanopy = t("Vegetación densa: baja la confianza", "Dense vegetation: lowers confidence")
    static let rLand = t("Eco medio, típico de suelo o pasto seco", "Medium echo, typical of soil or dry pasture")
    static let rDrained = t("Seco en varias pasadas donde suele haber agua", "Dry over several passes where water is usual")
    static let longPressHint = t("Mantenga pulsado el mapa para leer un punto.", "Press and hold the map to read a spot.")
    static let since = t("Desde el", "Since")
    static let legendRefuge = t("Límite del refugio", "Refuge boundary")
    static let lagoon = t("Laguna Caño Negro", "Laguna Caño Negro")
    static let whereWaterGoes = t("¿A dónde va el agua?", "Where does water go?")
    static let boatRoute = t("Ruta en bote", "Boat route")
    static let fieldChecks = t("Revisiones en campo", "Field checks")

    // time machine
    static let timeMachine = t("Máquina del tiempo", "Time machine")
    static let monthly = t("Cada mes desde 2024", "Monthly since 2024")
    static let radarPasses = t("Pasadas de radar 2026", "Radar passes 2026")
    static let showWater = t("Agua", "Water")
    static let showChange = t("Cambio", "Change")
    static let showOften = t("Frecuencia", "How often")
    static let ofOpenWater = t("de agua abierta en el refugio", "of open water in the refuge")
    static let plusVeg = t(", más {ha} ha bajo vegetación", ", plus {ha} ha under vegetation")
    static let againstNormal = t("respecto a lo normal para el mes", "against normal for the month")
    static let outlook = t("Perspectiva", "Outlook")
    static let outlookNote = t("Una perspectiva, no un pronóstico del tiempo.", "An outlook, not a weather forecast.")
    static let usual = t("Lo normal para el mes:", "Usual for the month:")
    static let outlookExpected = t("esperado", "expected")
    static let changeGained = t("Agua nueva", "New water")
    static let changeLost = t("Agua perdida", "Water lost")
    static let changeSince = t("desde la fecha anterior", "since the previous date")
    static let oftenNote = t("Más puntos, más veces con agua en estas fechas.", "Denser dots, wet more often across these dates.")
    static let play = t("Reproducir", "Play")
    static let pause = t("Pausa", "Pause")

    // field check
    static let checkTitle = t("Revisión en campo", "Field check")
    static let checkIntro = t("Tome una foto, marque lo que ve y la app lo compara con el radar en ese punto.", "Take a photo, mark what you see, and the app compares it with the radar at that spot.")
    static let takePhoto = t("Tomar foto", "Take photo")
    static let retake = t("Otra foto", "Retake")
    static let whatSee = t("¿Qué ve?", "What do you see?")
    static let obsWater = t("Agua", "Water")
    static let obsDry = t("Seco", "Dry")
    static let obsCanal = t("Canal nuevo", "New canal")
    static let obsFire = t("Fuego", "Fire")
    static let obsPollution = t("Contaminación", "Pollution")
    static let note = t("Nota (opcional)", "Note (optional)")
    static let save = t("Guardar revisión", "Save check")
    static let saved = t("Guardada en este teléfono.", "Saved on this phone.")
    static let radarAt = t("Radar, {date}:", "Radar, {date}:")
    static let radarSaysOpen = t("agua abierta aquí.", "open water here.")
    static let radarSaysVeg = t("agua bajo vegetación aquí.", "water under vegetation here.")
    static let radarSaysDry = t("seco aquí.", "dry here.")
    static let radarSaysDrained = t("posible drenaje aquí.", "possible drainage here.")
    static let radarSaysOutside = t("este punto está fuera del mapa.", "this spot is outside the map.")
    static let agrees = t("Coincide.", "Agrees.")
    static let disagrees = t("No coincide, vale la pena revisar de nuevo.", "Disagrees, worth a second look.")
    static let notComparable = t("El radar no ve esto; queda registrado para SINAC.", "Radar can't see this; it's recorded for SINAC.")
    static let evidenceNote = t("Que coincida es evidencia, no una prueba.", "Agreeing is evidence, not proof.")
    static let locating = t("Buscando su ubicación", "Finding your location")
    static let noLocation = t("Sin ubicación. Active la ubicación para comparar con el radar.", "No location. Turn on location to compare with the radar.")
    static let savedChecks = t("Revisiones guardadas", "Saved checks")
    static let noChecks = t("Todavía no hay revisiones.", "No checks yet.")
    static let delete = t("Borrar", "Delete")
    static let simulatedLocation = t("Ubicación simulada en el borde de la laguna", "Simulated location at the lagoon edge")

    // AR
    static let arTitle = t("Caño Negro sobre la mesa", "Caño Negro on the table")
    static let arHint = t("Apunte a una mesa y tóquela para poner el humedal.", "Point at a table and tap it to place the wetland.")
    static let arPlaced = t("Arrastre la fecha: la laguna se llena y se vacía, mes a mes.", "Drag the date: the lagoon fills and empties, month by month.")
    static let arPreview = t("Vista previa sin cámara. En un iPhone el modelo se pone sobre la mesa.", "Preview without the camera. On an iPhone the model sits on the table.")
    static let waterLevel = t("Nivel del agua", "Water level")
    static let waterLevelNote = t("Simulación, no un pronóstico.", "A simulation, not a forecast.")
    static let crossSection = t("Corte", "Cross-section")
    static let skin = t("Superficie", "Surface")
    static let skinPhoto = t("Foto", "Photo")
    static let skinCover = t("Cobertura", "Land cover")
    static let skinPlain = t("Relieve", "Relief")
    static let month = t("Mes", "Month")
    static let replace = t("Mover", "Move")
    static let arBedNote = t("El fondo de la laguna es una estimación: nadie ve bajo el agua.", "The lagoon bed is an estimate: no satellite sees under the water.")

    // report
    static let reportTitle = t("Informe de agua del humedal", "Wetland water report")
    static let reportFor = t("Para: SINAC, Área de Conservación Arenal Huetar Norte", "For: SINAC, Arenal Huetar Norte Conservation Area")
    static let generated = t("Generado", "Generated")
    static let share = t("Compartir informe", "Share report")
    static let reportChecks = t("Revisiones en campo", "Field checks")
    static let reportNoChecks = t("No hay revisiones en campo en este informe.", "No field checks in this report.")
    static let reportPasses = t("Pasadas recientes", "Recent passes")
    static let page = t("Página", "Page")

    // settings, alerts
    static let language = t("Idioma", "Language")
    static let followPhone = t("Como el teléfono", "Like the phone")
    static let alerts = t("Alertas", "Alerts")
    static let alertsBody = t("Reciba un aviso cuando llegue una pasada nueva.", "Get a notice when a new pass arrives.")
    static let alertsOn = t("Activar alertas", "Turn on alerts")
    static let alertsEnabled = t("Alertas activadas", "Alerts on")
    static let demoTools = t("Herramientas de demostración", "Demo tools")
    static let simulatePass = t("Simular la llegada de la pasada del {date}", "Simulate the {date} pass arriving")
    static let simulateNote = t("Envía en 5 segundos el aviso que recibirán los residentes. Es una simulación.", "Sends the alert residents will get, in 5 seconds. It's a simulation.")
    static let simulated = t("Aviso programado. Bloquee el teléfono.", "Alert scheduled. Lock the phone.")
    static let alertTitle = t("Nueva pasada del radar", "New radar pass")
    static let alertBody = t("La laguna {verb} {ha} ha desde el {date}. Hoy: {pct} respecto a lo normal.", "The lagoon {verb} {ha} ha since {date}. Now {pct} against normal.")
    static let about = t("Acerca de", "About")
    static let aboutBody = t("Town Lens convierte cada pasada del radar NISAR (NASA-ISRO) sobre Caño Negro en un acta con fecha y fuentes, para residentes y SINAC.", "Town Lens turns every NISAR (NASA-ISRO) radar pass over Caño Negro into a dated, sourced record for residents and SINAC.")
    static let done = t("Listo", "Done")
    // water route, boat route
    static let flowHint = t("Mantenga pulsado un punto: ¿a dónde va el agua desde ahí?", "Press and hold a spot: where does water from there go?")
    static let flowIntro = t("Elija un punto en el mapa. La ruta sigue la pendiente del terreno hasta el agua que está ahí casi todos los años.", "Pick a spot on the map. The route follows the slope of the ground to water that is there most years.")
    static let flowReaches = t("Llega al agua que está ahí casi todos los años.", "Reaches water that is there most years.")
    static let flowAlready = t("Este punto ya tiene agua casi todos los años.", "This spot already has water most years.")
    static let flowEdge = t("Sale del área del mapa antes de llegar al agua.", "Leaves the map before reaching water.")
    static let flowNote = t("Una ruta simple sobre el relieve (FABDEM), no un modelo hidrológico.", "A simple route over the ground (FABDEM), not a hydrology model.")
    static let drop = t("baja", "drop")
    static let climb = t("sube", "climb")
    static let boatHint = t("Mantenga pulsado para elegir de dónde sale el bote.", "Press and hold to choose where the boat starts.")
    static let boatTo = t("Hasta la laguna, según la pasada del {date}", "To the lagoon, from the {date} pass")
    static let boatPassable = t("Agua abierta, se puede pasar", "Open water, passable")
    static let boatUncertain = t("Bajo vegetación o canal angosto, incierto", "Under vegetation or narrow channel, uncertain")
    static let boatDry = t("Seco en esta pasada", "Dry on this pass")
    static let boatBlocked = t("Hay tramos secos: la ruta puede estar cortada.", "Some stretches are dry: the route may be blocked.")
    static let boatOpen = t("Hay agua en toda la ruta en esta pasada.", "There's water along the whole route on this pass.")
    static let boatNote = t("El radar no mide la profundidad: “se puede pasar” no quiere decir hondo ni seguro.", "Radar doesn't measure depth: “passable” doesn't mean deep or safe.")
}

extension Lang {
    func date(_ iso: String, year: Bool = true) -> String {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count >= 2 else { return iso }
        let es = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
        let en = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        let mon = (self == .es ? es : en)[p[1] - 1]
        guard p.count == 3 else { return self == .es ? "\(mon) \(p[0])" : "\(mon) \(p[0])" }
        if self == .es { return "\(p[2]) \(mon)\(year ? " \(p[0])" : "")" }
        return "\(mon) \(p[2])\(year ? ", \(p[0])" : "")"
    }

    /** "noviembre de 2026" / "November 2026" */
    func monthName(_ ym: String, short: Bool = false) -> String {
        let y = Int(ym.prefix(4)) ?? 2026, m = Int(ym.dropFirst(5).prefix(2)) ?? 1
        var c = DateComponents(); c.year = y; c.month = m; c.day = 15
        let d = Calendar(identifier: .gregorian).date(from: c) ?? .now
        let f = DateFormatter()
        f.locale = locale
        f.setLocalizedDateFormatFromTemplate(short ? "MMM" : "MMMMyyyy")
        return f.string(from: d)
    }

    func num(_ n: Int) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = locale
        return f.string(from: NSNumber(value: n)) ?? "\(n)"
    }

    func signed(_ n: Int) -> String { n > 0 ? "+\(num(n))" : n < 0 ? "−\(num(abs(n)))" : "0" }
    func pct(_ x: Double) -> String { signed(jsRoundI(x * 100)) + "%" }
}
