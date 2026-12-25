import Foundation
import HealthKit
import WebKit

/// HealthKit-Anbindung für eine spätere iPhone-App, die RØK in einer WKWebView zeigt.
/// Stellt der Web-App `window.RoekHealth` bereit (Aufbau: src/lib/health.ts, HealthBridge).
/// Noch nicht auf einem Gerät geprüft. Voraussetzungen und Einbau: docs/APPLE-HEALTH.md
final class RoekHealth: NSObject, WKScriptMessageHandlerWithReply {
    private let store = HKHealthStore()
    private static let day: DateFormatter = { let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f }()

    private var readTypes: Set<HKObjectType> {
        [HKQuantityType(.stepCount), HKQuantityType(.activeEnergyBurned), HKQuantityType(.heartRate), HKQuantityType(.restingHeartRate),
         HKQuantityType(.heartRateVariabilitySDNN), HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling),
         HKCategoryType(.sleepAnalysis), HKObjectType.workoutType()]
    }

    /// Vor dem Laden der Seite aufrufen.
    func install(in configuration: WKWebViewConfiguration) {
        let c = configuration.userContentController
        c.addScriptMessageHandler(self, contentWorld: .page, name: "roekHealth")
        c.addUserScript(WKUserScript(source: """
        window.RoekHealth = {
          available: () => webkit.messageHandlers.roekHealth.postMessage({ call: 'available' }),
          request: () => webkit.messageHandlers.roekHealth.postMessage({ call: 'request' }),
          read: since => webkit.messageHandlers.roekHealth.postMessage({ call: 'read', since })
        };
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // Nur die eigene Seite darf Gesundheitsdaten lesen
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any], let call = body["call"] as? String else { return (nil, "Ungültige Anfrage") }
        do {
            switch call {
            case "available": return (HKHealthStore.isHealthDataAvailable(), nil)
            case "request":
                try await store.requestAuthorization(toShare: [], read: readTypes)
                return (true, nil)
            case "read":
                let since = Date(timeIntervalSince1970: ((body["since"] as? Double) ?? 0) / 1000)
                return (try await read(since: since), nil)
            default: return (nil, "Unbekannter Aufruf")
            }
        } catch { return (nil, error.localizedDescription) }
    }

    private func read(since: Date) async throws -> [String: Any] {
        var values: [[String: Any]] = []
        values += try await daily(.stepCount, unit: .count(), options: .cumulativeSum, key: "steps", since: since)
        values += try await daily(.activeEnergyBurned, unit: .kilocalorie(), options: .cumulativeSum, key: "kcal", since: since)
        values += try await daily(.restingHeartRate, unit: .count().unitDivided(by: .minute()), options: .discreteAverage, key: "rhr", since: since)
        values += try await daily(.heartRateVariabilitySDNN, unit: .secondUnit(with: .milli), options: .discreteAverage, key: "hrv", since: since)
        values += try await sleep(since: since)
        return ["values": values, "workouts": try await workouts(since: since)]
    }

    /// HealthKit fasst mehrere Quellen selbst zusammen. Schritte von Uhr und Telefon zählen dadurch nicht doppelt.
    private func daily(_ id: HKQuantityTypeIdentifier, unit: HKUnit, options: HKStatisticsOptions, key: String, since: Date) async throws -> [[String: Any]] {
        let start = Calendar.current.startOfDay(for: since)
        let query = HKStatisticsCollectionQueryDescriptor(predicate: .quantitySample(type: HKQuantityType(id), predicate: HKQuery.predicateForSamples(withStart: start, end: nil)), options: options, anchorDate: start, intervalComponents: DateComponents(day: 1))
        var out: [[String: Any]] = []
        try await query.result(for: store).enumerateStatistics(from: start, to: Date()) { s, _ in
            guard let q = options == .cumulativeSum ? s.sumQuantity() : s.averageQuantity() else { return }
            out.append(["key": key, "date": Self.day.string(from: s.startDate), "value": q.doubleValue(for: unit).rounded()])
        }
        return out
    }

    private func sleep(since: Date) async throws -> [[String: Any]] {
        let asleep = HKCategoryValueSleepAnalysis.predicateForSamples(equalTo: HKCategoryValueSleepAnalysis.allAsleepValues)
        let range = HKQuery.predicateForSamples(withStart: since, end: nil)
        let samples = try await HKSampleQueryDescriptor(predicates: [.categorySample(type: HKCategoryType(.sleepAnalysis), predicate: NSCompoundPredicate(andPredicateWithSubpredicates: [asleep, range]))], sortDescriptors: [SortDescriptor(\.startDate)]).result(for: store)
        var nights: [String: (sum: TimeInterval, end: Date)] = [:]
        for s in samples {
            let d = Self.day.string(from: s.endDate)
            var n = nights[d] ?? (0, .distantPast)
            let from = max(s.startDate, n.end)
            if s.endDate > from { n.sum += s.endDate.timeIntervalSince(from); n.end = s.endDate }
            nights[d] = n
        }
        return nights.filter { $0.value.sum > 1800 }.map { ["key": "sleep", "date": $0.key, "value": ($0.value.sum / 360).rounded() / 10] }
    }

    private func workouts(since: Date) async throws -> [[String: Any]] {
        let list = try await HKSampleQueryDescriptor(predicates: [.workout(HKQuery.predicateForSamples(withStart: since, end: nil))], sortDescriptors: [SortDescriptor(\.startDate)]).result(for: store)
        let bpm = HKUnit.count().unitDivided(by: .minute())
        return list.map { w in
            let (raw, name) = Self.sport(w.workoutActivityType)
            let distance = [HKQuantityTypeIdentifier.distanceWalkingRunning, .distanceCycling, .distanceSwimming].compactMap { w.statistics(for: HKQuantityType($0))?.sumQuantity()?.doubleValue(for: .meter()) }.max()
            let hr = w.statistics(for: HKQuantityType(.heartRate))
            var o: [String: Any] = ["externalId": w.uuid.uuidString, "name": name, "sportRaw": raw, "startedAt": (w.startDate.timeIntervalSince1970 * 1000).rounded(), "duration": w.endDate.timeIntervalSince(w.startDate).rounded(), "moving": w.duration.rounded()]
            if let distance { o["distance"] = distance.rounded(); if w.duration > 0 { o["avgSpeed"] = distance / w.duration } }
            if let v = hr?.averageQuantity()?.doubleValue(for: bpm) { o["avgHr"] = v.rounded() }
            if let v = hr?.maximumQuantity()?.doubleValue(for: bpm) { o["maxHr"] = v.rounded() }
            if let v = w.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie()) { o["kcal"] = v.rounded() }
            return o
        }
    }

    private static func sport(_ t: HKWorkoutActivityType) -> (String, String) {
        switch t {
        case .running: return ("Running", "Lauf")
        case .cycling: return ("Cycling", "Radfahrt")
        case .hiking: return ("Hiking", "Wanderung")
        case .walking: return ("Walking", "Spaziergang")
        case .swimming: return ("Swimming", "Schwimmen")
        case .rowing: return ("Rowing", "Rudern")
        case .traditionalStrengthTraining, .functionalStrengthTraining: return ("Strength_Training", "Krafttraining")
        case .yoga, .flexibility, .pilates: return ("Yoga", "Yoga")
        default: return ("Other", "Training")
        }
    }
}
