"use client";

import { useState } from "react";
import { BarChart3, Megaphone, Users } from "lucide-react";
import { Tabs } from "@/components/ui/form";
import { SectionHeader } from "@/components/ui/primitives";
import { GroupsPanel } from "@/components/panels/groups-panel";
import { NoticesPanel } from "@/components/panels/notices-panel";
import { PollsPanel } from "@/components/panels/polls-panel";

type Tab = "avvisi" | "sondaggi" | "gruppi";

export function CommunicationHub() {
  const [tab, setTab] = useState<Tab>("avvisi");

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Comunicazione interna"
        subtitle="Avvisi con conferme di lettura, sondaggi in tempo reale e gruppi della comunità."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "avvisi", label: "Avvisi" },
          { value: "sondaggi", label: "Sondaggi" },
          { value: "gruppi", label: "Gruppi" },
        ]}
      />
      {tab === "avvisi" && <NoticesPanel />}
      {tab === "sondaggi" && <PollsPanel />}
      {tab === "gruppi" && <GroupsPanel />}
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-ardesia-2">
        <span className="flex items-center gap-1">
          <Megaphone size={11} /> Avvisi con priorità e letture
        </span>
        <span className="flex items-center gap-1">
          <BarChart3 size={11} /> Sondaggi con conteggio live
        </span>
        <span className="flex items-center gap-1">
          <Users size={11} /> Gruppi con bacheca
        </span>
      </p>
    </div>
  );
}
