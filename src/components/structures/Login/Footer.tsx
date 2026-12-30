"use client";

import { useTranslations } from "next-intl";

import { CSSClassNames } from "@/types";

import Button from "@/components/ui/Button";
import Footer from "@/components/ui/Footer";

interface Props extends Omit<React.HTMLAttributes<HTMLElement>, "className"> {
  classes?: CSSClassNames;
  idForm?: string;
}

function LoginFooter({ classes, idForm = "form" }: Props) {
  const t = useTranslations("auth.login");

  return (
    <Footer classes={classes}>
      <Button type="submit" variant="black" classes="w-full text-base" form={idForm}>
        {t("submit")}
      </Button>
    </Footer>
  );
}

export default LoginFooter;
