// Custom entry: uncaught JS errors are reported (redacted, consent-gated) from the very first module.
import './src/services/register-global-error-handlers';
// Background task definitions must load before (and without) any route module.
import './src/services/register-notification-task';
// Must stay the last import.
import 'expo-router/entry';
