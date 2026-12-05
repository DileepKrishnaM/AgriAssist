import { BrowserRouter, Routes, Route } from "react-router-dom";

import Register from "./pages/Register";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Weather from "./pages/Weather";

import CommunityDashboard from "./pages/CommunityDashboard";
import FinanceDashboard from "./pages/FinanceDashboard";
import CropManagement from "./pages/CropManagement";
import FarmingActivities from "./pages/FarmingActivities";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/weather" element={<Weather />} />
        <Route path="/" element={<Register />} />

        <Route path="/login" element={<Login />} />
                <Route
                    path="/login"
                    element={<Login />}
                />
                <Route
             path="/community"
               element={<CommunityDashboard />}
                 />

        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/crops" element={<CropManagement />} />
        <Route path="/activities" element={<FarmingActivities />} />
        <Route path="/finance" element={<FinanceDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
