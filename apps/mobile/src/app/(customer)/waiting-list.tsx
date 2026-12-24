import { routes } from "@/routes";
import { goBack } from "@/screens/customer/kit";
import { WaitingList } from "@/screens/waiting-list";

/** CA14 Tell me when you open here: from Home and Search where VyapaarMate isn't open yet. */
export default function CustomerWaitingList() {
  return <WaitingList kind="customer" from="area" onDone={() => goBack(routes.customer.home)} />;
}
