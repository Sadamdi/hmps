import { initThumbFallback } from '@/lib/thumb';
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./revamp/tokens.css";
import { applyUiHint } from "./revamp/ui-hint";
import { ErrorBoundary } from "./components/error-boundary";
import { installGlobalErrorMonitor } from "./lib/error-monitor";
import { installStaleChunkReload } from "./lib/stale-chunk-reload";

// Pasang pemantau error global (window.onerror + unhandledrejection).
installGlobalErrorMonitor();
// Versi lama setelah deploy → muat ulang sekali (bukan error 500)
installStaleChunkReload();

applyUiHint();
initThumbFallback();
createRoot(document.getElementById("root")!).render(
	<ErrorBoundary>
		<App />
	</ErrorBoundary>
);
