import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { createClient } from "./api/client";
import { ApiProvider } from "./api/context";
import { makeApi } from "./api/marketplace";
import { config } from "./lib/config";
import { SessionProvider } from "./session/SessionContext";
import "./styles/global.scss";

const client = createClient({ apiRoot: config.apiRoot });
const api = makeApi(client);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ApiProvider api={api}>
        <SessionProvider client={client} api={api}>
          <App />
        </SessionProvider>
      </ApiProvider>
    </BrowserRouter>
  </StrictMode>,
);
