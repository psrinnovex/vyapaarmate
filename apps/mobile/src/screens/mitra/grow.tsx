import { useMemo } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { growPlan, type GrowPlan, type GrowTo } from "@shared/mitra/grow";
import { Muted, Row } from "@/ui";
import { routes } from "@/routes";
import type { Day, Scope } from "./engine";
import { Title } from "./parts";

/** Where each step of the grow plan is done, in the business app. */
const ROUTE: Record<GrowTo, Href> = {
  profile: routes.business.settings.profile,
  menu: routes.business.menu,
  bank: routes.business.settings.bank,
  qr: routes.business.settings.qr,
  regulars: routes.business.mitra.regulars,
  offerNew: routes.business.offerNew,
  tip: routes.business.mitra.tip,
  paymentsCheck: routes.business.paymentsCheck,
};

/** The shop's grow plan from the same rows as the board around it (features/mitra/grow.ts). */
export function useGrowPlan(scope: Scope | null, days: Day[]) {
  return useMemo(() => (scope ? growPlan(scope, days) : null), [scope, days]);
}

const HEADING: Record<GrowPlan["stage"], string> = { setup: "Get ready for orders", first: "Get your first orders", growing: "To grow" };

/** The plan on a Mitra board: where the shop stands, then up to three steps, each opening its screen. */
export function GrowList({ plan, style }: { plan: GrowPlan | null; style?: object }) {
  if (!plan || !plan.steps.length) return null;
  return (
    <View style={[{ marginTop: 16 }, style]} testID="grow">
      <Title>{HEADING[plan.stage]}</Title>
      <Muted size={14} lh={1.4}>
        {plan.headline}
      </Muted>
      <View style={{ marginTop: 4 }}>
        {plan.steps.map((s, i) => (
          <Row key={s.id} title={s.title} sub={s.why} onPress={() => router.push(ROUTE[s.to])} divider={i < plan.steps.length - 1} accessibilityLabel={`${s.title}. ${s.why}`} />
        ))}
      </View>
    </View>
  );
}
