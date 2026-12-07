import React from "react"
import { createRoot } from "react-dom/client"
import { QueryProvider } from "../../lib/query-provider"
import { ThemeProvider } from "../../components/theme-provider"
import Home from "../../app/page"
import Login from "../../app/login/page"
import Register from "../../app/register/page"
import Dashboard from "../../app/dashboard/page"
import Condos from "../../app/condos/page"
import Tenants from "../../app/tenants/page"
import History from "../../app/tenant-history/page"
import Rent from "../../app/rent/page"
import Financials from "../../app/financials/page"
import Personal from "../../app/personal-finance/page"
import Reports from "../../app/reports/page"
import Notifications from "../../app/notifications/page"
import { ReviewDataProvider, ScenarioControls } from "./mocks"
import { Catalogue } from "./catalogue"

const routes: Record<string, React.ComponentType> = { "/": Home, "/login": Login, "/register": Register, "/dashboard": Dashboard, "/condos": Condos, "/tenants": Tenants, "/tenant-history": History, "/rent": Rent, "/financials": Financials, "/personal-finance": Personal, "/reports": Reports, "/notifications": Notifications, "/components": Catalogue }
const Page = routes[location.pathname] ?? Notifications
createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
    <QueryProvider><ReviewDataProvider>
      <ScenarioControls routes={Object.keys(routes)} />
      <div className="preview-page"><Page /></div>
    </ReviewDataProvider></QueryProvider>
  </ThemeProvider>,
)
