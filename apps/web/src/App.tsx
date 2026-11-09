import "./App.css";
import { Sidebar } from "./components/Sidebar";
import { DashboardPage } from "./pages/DashboardPage";

function App() {
  return (
    <div className="app">
      <Sidebar />
      <DashboardPage />
    </div>
  );
}

export default App;
