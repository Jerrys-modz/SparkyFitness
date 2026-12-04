# Garmin (Connect IQ) on iOS

`GarminLink.swift` is the iOS transport for the Garmin watch app, the second
thin layer beside Android's `GarminLink.kt`. It is written against Garmin's
Connect IQ iOS SDK but has **not been compiled or run**: the SDK is not
vendored and was not available where this was written.

Until `ConnectIQ.xcframework` is added the whole file compiles to a stub
(`#if canImport(ConnectIQ)`), `isGarminAvailable()` is false and the app builds
as before.

To try it:

1. Download the Connect IQ Mobile SDK for iOS from Garmin (developer account;
   check its licence before committing the framework to a public repo) and
   add `ConnectIQ.xcframework` to this pod (`s.vendored_frameworks` in
   `WatchConnectivityModule.podspec`).
2. `npx expo prebuild --clean` (the `withGarminIos` plugin adds `gcm-ciq` to
   `LSApplicationQueriesSchemes` and the `sparkyfitness-ciq` return scheme).
3. Build to a real iPhone with Garmin Connect installed and a paired watch,
   open Settings > Garmin, tap **Choose watches in Garmin Connect**.

Things to check against the real SDK, because they were written from memory:
the delegate method signatures, `IQSendMessageResult`'s cases, the
`openApp` call, `IQDevice` / `IQApp` initialisers, and that the SDK is only
called on the main thread (it creates CoreBluetooth with no queue).

Known iOS limits: messages from the watch reach the phone only while the app is
alive (iOS suspends it), so the watch's glance refreshes when the app is open
or running in the background, not otherwise. Protocol: `agent-docs/garmin.md`.
