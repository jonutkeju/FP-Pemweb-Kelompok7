import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import AuthPage from "./pages/AuthPage";
import DisplayPage from "./pages/DisplayPage";
import SessionPage from "./pages/SessionPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AuthPage />} />
        <Route path="/display" element={<DisplayPage />} />
        <Route path="/session" element={<SessionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
