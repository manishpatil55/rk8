import { permanentRedirect } from "next/navigation";

/** the player's own games are the front page now */
export default function OldLocalPage() {
  permanentRedirect("/");
}
