import { createBrowserRouter } from "react-router-dom";
import LiveView from "../../presenation/LiveView";
import { WeekSumView } from "../../presenation/WeekSumView";
import LoginPage from "../../presenation/LoginPage";
import RegisterPage from "../../presenation/RegisterPage";
import RootLayout from "./RootLayout";
import StatsView from "../../presenation/StatsView";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <WeekSumView />,
      },
      // Distinct keys so the top bar "This week" link remounts (and reloads) LiveView from a past week.
      {
        path: "/LiveView",
        element: <LiveView key="current-week" />,
      },
      {
        path: "/LiveView/:WeekDate",
        element: <LiveView key="any-week" />,
      },
      {
        path: "/Stats",
        element: <StatsView />,
      },

      {
        path: "/Login",
        element: <LoginPage />,
      },
      {
        path: "/Register",
        element: <RegisterPage />,
      },
    ],
  },
]);
