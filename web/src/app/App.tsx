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
      <div
        className={
          "workspace " +
          (workspace.panel ? "panelOpen" : "") +
          (workspace.collapsed ? " collapsed" : "")
        }
      >
        <Sidebar {...workspace.sidebar} />
        <Results {...workspace.results} />
      </div>
      {workspace.confirmation && <Confirmation {...workspace.confirmation} />}
    </>
  );
}
