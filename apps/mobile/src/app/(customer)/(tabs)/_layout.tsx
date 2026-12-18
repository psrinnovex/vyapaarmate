import { Tabs } from "expo-router";
import { CUSTOMER_TABS, TabBar } from "@/ui";
import { guardScreen } from "@/screens/crash";

/** Customer tabs (board CA06): Home, Search, Scan, Orders, Account. */
export default function CustomerTabs() {
  return (
    <Tabs initialRouteName="home" screenLayout={guardScreen} tabBar={(props) => <TabBar {...props} tabs={CUSTOMER_TABS} />} screenOptions={{ headerShown: false, animation: "fade" }}>
      {CUSTOMER_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
