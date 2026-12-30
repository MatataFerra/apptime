import { useTranslations } from "next-intl";

import Options from "@/components/structures/Home/Options";
import Stack from "@/components/ui/Stack";
import Text from "@/components/ui/Text";

/** Everything that isn't logging work, in the side menu's groups. */
const GROUPS = [
  { key: "see_money", items: ["dashboard", "estimate", "compare", "taxes"] },
  { key: "reports", items: ["extensions"] },
] as const;

function MainOptions() {
  const t = useTranslations("home.sections");

  return (
    <div className="flex w-full flex-col gap-6">
      {GROUPS.map(({ key, items }) => (
        <Stack key={key} orientation="vertical" spacing={2.5} classes="w-full">
          <Text as="h2" variant="label" classes="px-1 text-ink-muted">
            {t(key)}
          </Text>
          <Options items={[...items]} />
        </Stack>
      ))}
    </div>
  );
}

export default MainOptions;
