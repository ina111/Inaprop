import { Study } from "../robust/Study";
import { Confirmation } from "./Confirmation";
import { useWorkspace } from "./useWorkspace";
import { Header } from "./Header";
import { Sidebar } from "../design/Sidebar";
import { Results } from "../results/Results";
export function App() {
  const workspace = useWorkspace();
  return (
    <>
      <Header {...workspace.header} />
      <div className={workspace.panel ? "workspace panelOpen" : "workspace"}>
        {workspace.header.mode === "robust" ? (
          <Study key={workspace.header.current.id} {...workspace.robust} />
        ) : (
          <>
            <Sidebar {...workspace.sidebar} />
            <Results {...workspace.results} />
          </>
        )}
      </div>
      {workspace.confirmation && <Confirmation {...workspace.confirmation} />}
    </>
  );
}
