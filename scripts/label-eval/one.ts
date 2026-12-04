// Runs one link through the server's label photo code: npm run label-eval:one <link>
import { fetchLabelImage } from "../../src/lib/web-image";
const img = await fetchLabelImage(process.argv[2]);
console.log(img.ok ? `saved, label ${img.width}px wide` : `REFUSED – ${img.reason}`);
