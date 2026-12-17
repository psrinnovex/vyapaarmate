import { useMemo, useRef } from "react";
import { View } from "react-native";
import { istDay } from "@shared/sync/model";
import { Chip, Muted, Night, Num, Screen, Skeleton, Text } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { clinicStore, useLocal } from "@/screens/business/stores";
import { doctorOnDuty, type Doctor } from "@/screens/business/service-rules";
import { clinicDay, dayCompare, forecastDay, morningCap } from "@/screens/mitra/engine";
import { Bars, MitraChip, MitraHead, OnceButton, TipRow, Title, useMitraData } from "@/screens/mitra/parts";
import { GrowList, useGrowPlan } from "@/screens/mitra/grow";
import { hourNum, hourWord, oneLine, plural, rangeWords, WEEKDAYS } from "@/screens/mitra/words";

const CLOSES = /closes when \d+ tokens are given/;
const morning = (d: Doctor) => / am/.test(d.hours.split(" to ")[0] ?? "") && !d.leaveUntil;

/**
 * AI10 Today at the clinic: the patients forecast (token counts only), patients per hour with the
 * queue's wait at the duty doctor's minutes per patient, and a cap for morning tokens when the
 * forecast says waits would pass 45 minutes.
 */
export default function MitraClinic() {
  const { shop, ready, now, scope, days } = useMitraData();
  const grow = useGrowPlan(scope, days);
  const clinic = useLocal(clinicStore);
  const doctor = doctorOnDuty(clinic);
  const perPatient = doctor?.perPatient || 15;
  const undo = useRef<{ id: string; queue: string } | null>(null);
  const today = istDay(now);
  const data = useMemo(() => {
    const f = forecastDay(days, today);
    const hours = clinicDay(days, f, perPatient);
    return { f, hours, cap: morningCap(hours, f, perPatient), compare: dayCompare(days, today) };
  }, [days, today, perPatient]);

  const back = routes.business.reception as string;
  if (!ready || !shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <MitraHead title="Today at the clinic" backTo={back} right={<MitraChip />} />
        <Skeleton h={120} r={16} style={{ marginTop: 12 }} />
        <Skeleton h={120} r={14} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  const { f, hours, cap } = data;
  const worst = Math.max(0, ...hours.map((h) => h.wait));

  const setCap = () => {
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

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <MitraHead title="Today at the clinic" backTo={back} right={<MitraChip />} />
      <Muted size={14} lh={1.45} style={{ marginTop: 4 }}>
        {shop.name}, {WEEKDAYS[f?.weekday ?? new Date(`${today}T12:00:00Z`).getUTCDay()]}. Queue and staffing hints only: token counts and times, never patients or health details.
      </Muted>

      {grow && grow.stage !== "growing" ? <GrowList plan={grow} style={{ marginTop: 12 }} /> : null}

      <Night style={{ borderRadius: 16, padding: 16, marginTop: 12 }}>
        <Text size={13} muted>
          Forecast: patients
        </Text>
        {f ? (
          <>
            <Num size={34} green style={{ marginTop: 4 }}>
              {rangeWords(f)}
            </Num>
            <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
              {oneLine([data.compare ?? `From your last ${plural(f.used, "day")} like today.`])}
            </Text>
          </>
        ) : (
          <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
            Mitra gives a range after 3 earlier days of tokens. So far it has {plural(days.length, "day")}.
          </Text>
        )}
      </Night>

      {grow?.stage === "growing" ? <GrowList plan={grow} /> : null}

      {hours.length ? (
        <>
          <Title style={{ marginTop: 16 }}>Patients per hour and the wait</Title>
          <View style={{ marginTop: 8 }}>
            <Bars
              height={76}
              gap={8}
              bars={hours.map((h) => ({ label: hourNum(h.hour), value: h.patients, top: `${h.wait}m`, tone: h.wait >= 30 && h.wait === worst ? "alert" : "ink" }))}
              accessibilityLabel={hours.map((h) => `${hourWord(h.hour)}: about ${Math.round(h.patients)} patients, wait ${h.wait} minutes`).join(". ")}
            />
          </View>
          <Muted size={12} style={{ marginTop: 4 }}>
            Wait at {perPatient} minutes a patient with one doctor{doctor ? `, ${doctor.name}` : ""}
          </Muted>
        </>
      ) : null}

      <Title style={{ marginTop: 16 }}>Tips</Title>
      {cap ? (
        <TipRow
          title={`Stop new tokens at ${cap.cap} for the morning`}
          why={`After ${cap.cap}, waits pass 45 minutes before ${hourWord(cap.until)}`}
          right={<OnceButton label="Set" done="Set" message={`Morning tokens stop at ${cap.cap}`} onDo={setCap} onUndo={undoCap} />}
        />
      ) : null}
      <TipRow title="Tell patients to come at their time" why="Each token sees an arrival time in the app, updated live" right={<Chip tone="ok">On</Chip>} divider={false} />
    </Screen>
  );
}
