"use client";

import { useMemo, useRef } from "react";
import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { clinicDay, dayCompare, forecastDay, morningCap } from "@/features/mitra/engine";
import { hourNum, hourWord, plural, rangeWords, WEEKDAYS } from "@/features/mitra/words";
import { istDay } from "@/features/sync/model";
import { clinicStore, doctorOnDuty, type Doctor } from "./clinic";
import { CLINIC_SHOP, Connecting } from "./live";
import { useLocal } from "./local-store";
import { DrawOnView, OnceButton } from "./mitra";
import { GrowList, mitraBoard, useGrowPlan, useKindBoard, useMitraLive } from "./mitra-live";

const CLOSES = /closes when \d+ tokens are given/;
const morning = (d: Doctor) => / am/.test(d.hours.split(" to ")[0] ?? "") && !d.leaveUntil;

/**
 * AI10 Today at the clinic: the patients forecast (token counts only), patients per hour with the
 * queue's wait at the duty doctor's minutes per patient, and a cap for morning tokens when the
 * forecast says waits would pass 45 minutes. The same engine as the phone's board.
 */
function ScreenAi10Clinic() {
  const { ready, shop, now, scope, days } = useMitraLive(CLINIC_SHOP);
  const grow = useGrowPlan(scope, days);
  useKindBoard(shop?.kind, "clinic");
  const clinic = useLocal(clinicStore);
  const doctor = doctorOnDuty(clinic);
  const perPatient = doctor?.perPatient || 15;
  const undo = useRef<{ id: string; queue: string } | null>(null);
  const today = now ? istDay(now) : "";
  const data = useMemo(() => {
    if (!today) return null;
    const f = forecastDay(days, today);
    const hours = clinicDay(days, f, perPatient);
    return { f, hours, cap: morningCap(hours, f, perPatient), compare: dayCompare(days, today) };
  }, [days, today, perPatient]);

  const setCap = () => {
    const cap = data?.cap;
    if (!cap) return false;
    const target = clinic.doctors.find((d) => d.id === clinic.onDuty && morning(d)) ?? clinic.doctors.find(morning);
    if (!target) return false;
    const before = target.queue;
    undo.current = { id: target.id, queue: before };
    const queue = CLOSES.test(before) ? before.replace(CLOSES, `closes when ${cap.cap} tokens are given`) : `${before ? `${before}, ` : ""}closes when ${cap.cap} tokens are given`;
    clinicStore.set((c) => ({ ...c, doctors: c.doctors.map((d) => (d.id === target.id ? { ...d, queue } : d)) }));
    return true;
  };
  const undoCap = () => {
    const was = undo.current;
    if (was) clinicStore.set((c) => ({ ...c, doctors: c.doctors.map((d) => (d.id === was.id ? { ...d, queue: was.queue } : d)) }));
  };

  const worst = data ? Math.max(0, ...data.hours.map((h) => h.wait)) : 0;
  const top = data ? Math.max(1, ...data.hours.map((h) => h.patients)) : 1;

  return (
    <PhoneScreen area="console" pad="48px 16px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/reception" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Today at the clinic
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
      </div>
      {!ready || !data || !shop ? (
        <Connecting />
      ) : (
        <>
          <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
            {shop.name}, {WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()]}. Queue and staffing hints only: token counts and times, never patients or health details.
          </p>
          {grow && grow.stage !== "growing" && <GrowList plan={grow} style={{ marginTop: "12px" }} />}
          <div className="night" style={{ borderRadius: "16px", padding: "14px 16px", marginTop: "12px" }}>
            <p style={{ fontSize: "13px", color: "#a6ada3" }}>Forecast: patients</p>
            {data.f ? (
              <>
                <p>
                  <span className="num" style={{ fontSize: "32px", color: "#1ec926" }}>
                    {rangeWords(data.f)}
                  </span>
                </p>
                <p style={{ fontSize: "14px" }}>{data.compare ?? `From your last ${plural(data.f.used, "day")} like today`}</p>
              </>
            ) : (
              <p style={{ fontSize: "14px", marginTop: "4px" }}>Mitra gives a range after 3 earlier days of tokens. So far it has {plural(days.length, "day")}.</p>
            )}
          </div>
          {grow?.stage === "growing" && <GrowList plan={grow} />}
          {data.hours.length > 0 && (
            <>
              <p style={{ fontWeight: "600", marginTop: "16px" }}>Patients per hour and the wait</p>
              <DrawOnView style={{ display: "flex", gap: "6px", alignItems: "flex-end", height: "104px", marginTop: "8px" }}>
                <span className="sr-only">{data.hours.map((h) => `${hourWord(h.hour)}: about ${Math.round(h.patients)} patients, wait ${h.wait} minutes`).join(". ")}</span>
                {data.hours.map((h) => (
                  <div key={h.hour} aria-hidden style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
                    <span className="num" style={{ fontSize: "11px" }}>
                      {h.wait}m
                    </span>
                    <span style={{ width: "100%", height: `${Math.max(4, Math.round((h.patients / top) * 72))}px`, borderRadius: "4px 4px 0 0", background: h.wait >= 30 && h.wait === worst ? "#c21f1f" : "#000" }} />
                    <span className="muted" style={{ fontSize: "11px" }}>
                      {hourNum(h.hour)}
                    </span>
                  </div>
                ))}
              </DrawOnView>
              <p className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
                Wait at {perPatient} minutes a patient with one doctor{doctor ? `, ${doctor.name}` : ""}
              </p>
            </>
          )}
          <p style={{ fontWeight: "600", marginTop: "16px" }}>Tips</p>
          <div style={{ marginTop: "6px" }}>
            {data.cap && (
              <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
                <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                  <b>Stop new tokens at {data.cap.cap} for the morning</b>
                  <br />
                  <span className="muted" style={{ fontSize: "14px" }}>
                    After {data.cap.cap}, waits pass 45 minutes before {hourWord(data.cap.until)}
                  </span>
                </span>
                <OnceButton label="Set" done="Set" message={`Morning tokens stop at ${data.cap.cap}`} onDo={setCap} onUndo={undoCap} />
              </div>
            )}
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                <b>Tell patients to come at their time</b>
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  Each token sees an arrival time in the app, updated live
                </span>
              </span>
              <span className="chip ok">On</span>
            </div>
          </div>
        </>
      )}
    </PhoneScreen>
  );
}

export const Ai10ClinicBoard = mitraBoard(ScreenAi10Clinic);
