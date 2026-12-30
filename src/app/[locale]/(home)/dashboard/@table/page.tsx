import { getTranslations } from "next-intl/server";

import Stack from "@/components/ui/Stack";
import Text from "@/components/ui/Text";

import { PickupDate, SelectToggle } from "./lazy";

export default async function Table() {
  const t = await getTranslations("dashboard.history");

  return (
    <Stack
      orientation="horizontal"
      alignItems="center"
      justifyContent="between"
      classes="w-full flex-wrap gap-y-1"
    >
      <Text as="h2" classes="shrink-0 text-[0.9375rem] font-semibold">
        {t("title")}
      </Text>
      <Stack alignItems="center" classes="ml-auto flex-wrap justify-end gap-1">
        <SelectToggle />
        <PickupDate />
      </Stack>
    </Stack>
  );
}
