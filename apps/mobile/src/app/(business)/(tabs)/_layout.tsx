import { Redirect, Tabs } from "expo-router";
import { BUSINESS_TABS, TabBar } from "@/ui";
import { isBusiness, useAccount } from "@/sync";
import { routes } from "@/routes";

/** Business tabs (board B14-counter-phone): Counter, Orders, Menu, Money, More. Owners and staff only. */
export default function BusinessTabs() {
  const { loaded, account } = useAccount();
  if (loaded && !isBusiness(account)) return <Redirect href={routes.business.signIn} />;
  return (
    <Tabs initialRouteName="counter" tabBar={(props) => <TabBar {...props} tabs={BUSINESS_TABS} />} screenOptions={{ headerShown: false, animation: "fade" }}>
      {BUSINESS_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
