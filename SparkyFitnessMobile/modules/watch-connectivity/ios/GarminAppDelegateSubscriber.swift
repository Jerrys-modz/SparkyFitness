import ExpoModulesCore
import UIKit

/// Garmin Connect returns to the app through `sparkyfitness-ciq://` after the
/// device picker; the Connect IQ SDK has to parse that URL itself.
public class GarminAppDelegateSubscriber: ExpoAppDelegateSubscriber {
    public func application(
        _ app: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        GarminLink.shared.handleOpenUrl(url)
    }
}
