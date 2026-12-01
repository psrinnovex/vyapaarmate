import { PhoneScreen } from "@/ui/vm";
import { ItemEditorLive } from "./parts/B24-item-editor-live";
import "./shop-ops.css";

/** B24 Item editor */
export default function ScreenB24ItemEditor() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0">
      <ItemEditorLive />
    </PhoneScreen>
  );
}

export const title = "Item editor";
