import { installGlobalErrorHandlers } from './global-error-handler';

// Side-effect module, imported first by the app entry (index.ts) so it also covers headless launches.
installGlobalErrorHandlers();
