import { Redirect, Tabs } from "expo-router";
import { BUSINESS_TABS } from "@/ui";
import { isBusiness, useAccount } from "@/sync";
import { routes } from "@/routes";
import { BusinessTabBar } from "@/screens/business/tab-bar";
import { guardScreen } from "@/screens/crash";

/** Business tabs (board B14-counter-phone): Counter, Orders, Menu, Money, More. Owners and staff only.
 * The Orders tab shows how many new orders wait; a strip above the tabs shows unsent changes. */
export default function BusinessTabs() {
  const { loaded, account } = useAccount();
  if (loaded && !isBusiness(account)) return <Redirect href={routes.business.signIn} />;
  return (
    <Tabs initialRouteName="counter" screenLayout={guardScreen} tabBar={(props) => <BusinessTabBar {...props} />} screenOptions={{ headerShown: false, animation: "fade" }}>
      {BUSINESS_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
