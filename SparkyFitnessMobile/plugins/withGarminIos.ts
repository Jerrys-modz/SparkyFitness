import { ConfigPlugin, withInfoPlist } from 'expo/config-plugins';

/**
 * iOS config for the Garmin (Connect IQ) link, see
 * `modules/watch-connectivity/ios/GarminLink.swift`:
 * - `gcm-ciq` in `LSApplicationQueriesSchemes`, so the app may ask whether
 *   Garmin Connect is installed and open its device picker;
 * - the return URL scheme Garmin Connect opens after the picker (kept apart
 *   from the app's own scheme so Expo's linking never sees it).
 * The Connect IQ framework itself is vendored by hand (Garmin's SDK terms),
 * see `modules/watch-connectivity/ios/README-garmin.md`.
 */
export const GARMIN_QUERY_SCHEME = 'gcm-ciq';
export const GARMIN_RETURN_SCHEME = 'sparkyfitness-ciq';

const withGarminIos: ConfigPlugin = (config) =>
  withInfoPlist(config, (mod) => {
    const queries = new Set<string>(
      mod.modResults.LSApplicationQueriesSchemes ?? []
    );
    queries.add(GARMIN_QUERY_SCHEME);
    mod.modResults.LSApplicationQueriesSchemes = [...queries];

    const types = mod.modResults.CFBundleURLTypes ?? [];
    const has = types.some((type) =>
      type.CFBundleURLSchemes?.includes(GARMIN_RETURN_SCHEME)
    );
    if (!has) {
      types.push({
        CFBundleURLName: 'garmin-connect-iq',
        CFBundleURLSchemes: [GARMIN_RETURN_SCHEME],
      });
    }
    mod.modResults.CFBundleURLTypes = types;
    return mod;
  });

export default withGarminIos;
