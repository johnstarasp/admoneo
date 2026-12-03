// Custom entry: background task definitions must load before (and without) any route module.
import './src/services/register-notification-task';
// Must stay the last import.
import 'expo-router/entry';
