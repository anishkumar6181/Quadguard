import app from "./app.js";
import { config } from "./config.js";
app.listen(config.port, () => console.log(`QuadGuard API running at http://localhost:${config.port}`));
