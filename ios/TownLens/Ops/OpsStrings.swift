import SwiftUI
import TownLensKit

// The field office's words (web/src/ops/Campo.tsx and Login.tsx), Spanish first, as in L10n.swift.

private func t(_ es: String, _ en: String) -> Tr { Tr(es: es, en: en) }

extension Bi {
    var tr: Tr { Tr(es: es, en: en) }
    func `in`(_ l: Lang) -> String { l == .es ? es : en }
}

enum LO {
    // sign-in
    static let office = t("Oficina de campo", "Field office")
    static let signIn = t("Entrar", "Sign in")
    static let officeFooter = t("Para los guardaparques que reciben trabajo de la oficina del refugio, y los vecinos que le mandan reportes.", "For rangers who get work from the refuge office, and neighbours who send it reports.")
    static let crewEntry = t("Guardaparques: entrar", "Rangers: sign in")
    static let signInIntro = t(
        "La oficina del refugio reparte el trabajo de campo: revisar un posible drenaje, tomar una muestra de agua, verificar lo que reportó un vecino. Entre para verlo en el teléfono.",
        "The refuge office hands out field work: check a possible drainage, take a water sample, verify what a neighbour reported. Sign in to see it on your phone.")
    static let asCrew = t("Entrar como guardaparques (demo)", "Sign in as a ranger (demo)")
    static let asCrewNote = t("Karla Vargas: acepta trabajos, va y manda el informe.", "Karla Vargas: accepts jobs, goes and sends the report.")
    static let asResident = t("Entrar como residente (demo)", "Sign in as a resident (demo)")
    static let asResidentNote = t("Manda lo que ve a la oficina desde Reportar.", "Sends what they see to the office from Report.")
    static let asOffice = t("Oficina (abre el tablero web)", "Office (opens the web board)")
    static let asOfficeNote = t("La coordinación trabaja en la computadora.", "The coordinator works on a computer.")
    static let demoNote = t("Cuentas de demostración del hackatón: los datos son de ejemplo.", "Hackathon demo accounts: the data are examples.")
    static let signedInAs = t("Entró como", "Signed in as")
    static let signOut = t("Salir", "Sign out")
    static let signInFailed = t("No se pudo entrar. Revise la conexión y pruebe otra vez.", "Couldn't sign in. Check the connection and try again.")
    static let server = t("Servidor", "Server")
    static let roleCrew = t("Equipo de campo", "Field crew")
    static let roleResident = t("Residente", "Resident")
    static let roleCoordinator = t("Coordinación", "Coordinator")

    // the work tab
    static let tabWork = t("Trabajo", "Work")
    static let myWork = t("Mi trabajo", "My work")
    static let todayIAm = t("Hoy estoy", "Today I'm")
    static let imAvailable = t("Estoy disponible", "I'm available")
    static let notToday = t("Hoy no puedo", "Not today")
    static let offered = t("Le ofrecen", "Offered to you")
    static let accept = t("Acepto", "Accept")
    static let cant = t("No puedo", "Can't")
    static let whyCant = t("¿Por qué no puede?", "Why can't you?")
    static let officeSees = t("La oficina lo ve.", "The office sees this.")
    static let send = t("Mandar", "Send")
    static let cancel = t("Cancelar", "Cancel")
    static let reason = t("Motivo", "Reason")
    static let noDate = t("Sin fecha", "No date")
    static let inAll = t("en total", "in all")
    static let today = t("Hoy", "Today")
    static let nothingToday = t("Nada para hoy.", "Nothing for today.")
    static let comingUp = t("Lo que viene", "Coming up")
    static let doneWeek = t("Terminados esta semana", "Done this week")
    static let reviewed = t("revisado", "reviewed")
    static let loading = t("Cargando…", "Loading…")
    static let offlineCopy = t("Sin conexión: esto es lo último que se cargó.", "No connection: this is the last copy loaded.")
    static let couldntLoad = t("No se pudo cargar el trabajo. Deslice hacia abajo para intentar otra vez.", "Couldn't load the work. Pull down to try again.")
    static let signedOut = t("La sesión terminó. Entre otra vez en Ajustes > Oficina de campo.", "The session ended. Sign in again in Settings > Field office.")
    static let queuedOne = t("1 envío guardado en el teléfono: se manda cuando haya señal.", "1 item saved on the phone: it goes when there's signal.")
    static let queuedMany = t("{n} envíos guardados en el teléfono: se mandan cuando haya señal.", "{n} items saved on the phone: they go when there's signal.")
    static let queuedNow = t("Sin señal: guardado en el teléfono, se manda cuando haya señal.", "No signal: saved on the phone, it goes when there's signal.")
    static let refused = t("La oficina no lo aceptó: {why}", "The office didn't accept it: {why}")

    // a job
    static let directions = t("Cómo llegar", "Directions")
    static let onMyWay = t("Voy en camino", "On my way")
    static let onSite = t("Ya llegué", "I'm on site")
    static let atSite = t("Está en el sitio.", "You're on site.")
    static let whatToCheck = t("Qué revisar", "What to check")
    static let take = t("Lleve:", "Take:")
    static let notYours = t("Este trabajo no es suyo o ya no existe.", "This job isn't yours or no longer exists.")
    static let sentReviewing = t("Informe enviado. La oficina lo revisa.", "Report sent. The office is reviewing it.")
    static let closedThanks = t("La oficina lo revisó y lo cerró. Gracias.", "The office reviewed and closed it. Thank you.")
    static let queuedReport = t("Informe guardado en el teléfono: se manda cuando haya señal.", "Report saved on the phone: it goes when there's signal.")

    // the report
    static let report = t("Informe", "Report")
    static let tellByVoice = t("Contar por voz", "Tell it by voice")
    static let recording = t("Grabando {s} s: toque para terminar", "Recording {s} s: tap to finish")
    static let listening = t("Escuchando…", "Listening…")
    static let voiceHint = t("Hable normal; la IA llena el informe y usted lo revisa.", "Just talk; AI fills the report and you check it.")
    static let micDenied = t("No se pudo usar el micrófono. Revise el permiso en Ajustes del iPhone.", "Couldn't use the microphone. Check the permission in the iPhone's Settings.")
    static let voiceNotSetUp = t("La voz necesita la IA configurada. Llene el informe a mano.", "Voice needs AI set up. Fill the report by hand.")
    static let voiceFailed = t("No se pudo leer la nota de voz. Llene el informe a mano o pruebe otra vez.", "Couldn't read the voice note. Fill it in by hand or try again.")
    static let voiceOffline = t("Sin señal: la voz necesita conexión. Llene el informe a mano.", "No signal: voice needs a connection. Fill the report by hand.")
    static let voiceSilent = t("No se oyó nada. Hable cerca del teléfono, al menos un par de segundos.", "Nothing was heard. Speak close to the phone, for at least a couple of seconds.")
    static let whatItHeard = t("Lo que entendió", "What it heard")
    static let aiFilled = t("La IA llenó lo marcado con IA. Revíselo antes de mandar.", "AI filled what's marked AI. Check it before sending.")
    static let outcome = t("Resultado", "Outcome")
    static let whatIUsed = t("Lo que usé", "What I used")
    static let note = t("Nota", "Note")
    static let takePhoto = t("Tomar una foto", "Take a photo")
    static let retake = t("Otra foto", "Retake")
    static let finishSend = t("Terminar y mandar el informe", "Finish and send the report")
    static let sending = t("Mandando…", "Sending…")
    static let radarSaw = t("El radar vio en este punto: {what}. Anote lo que usted ve, aunque no coincida.", "The radar saw at this spot: {what}. Record what you see, even if it differs.")
    static let radarOpen = t("agua abierta", "open water")
    static let radarVeg = t("agua bajo plantas", "water under plants")
    static let radarDry = t("seco", "dry")

    // a resident's field check to the office
    static let sendToOffice = t("Mandar a la oficina", "Send to the office")
    static let sentToOffice = t("Mandado a la oficina del refugio. Lo revisan y le avisan.", "Sent to the refuge office. They'll check it and let you know.")
    static let officeNeedsSignIn = t("Para mandarlo a la oficina, entre como residente en Ajustes > Oficina de campo.", "To send it to the office, sign in as a resident in Settings > Field office.")
    static let fromPhone = t("Reporte desde el teléfono", "Report from the phone")

    static func role(_ r: String) -> Tr {
        switch r {
        case "crew": roleCrew
        case "resident": roleResident
        default: roleCoordinator
        }
    }
}
