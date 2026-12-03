import { connection } from "next/server"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { RaceResults } from "@/components/race-results"
import { loadRaceRows } from "@/lib/race-data"

export const iframeHeight = "800px"

export const description = "A sidebar with a header and a search form."

export default async function Page() {
  await connection() // fresh races on every request (and every auto-refresh), never prerendered
  const load = await loadRaceRows()
  return (
    <div className="[--header-height:calc(--spacing(14))]">
      <SidebarProvider className="flex flex-col">
        <SiteHeader />
        <div className="flex flex-1">
          <AppSidebar />
          <SidebarInset>
            <div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8">
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Flyball Timing Dashboard</h1>
              <RaceResults
                rows={load.ok ? load.rows : []}
                error={load.ok ? null : load.message}
              />
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  )
}
