import React, { useEffect } from "react";
import { useNavigation } from "@react-navigation/native";
import { useCanUseDevLab } from "../../hooks/useCanUseDevLab";

/** Renders a lab screen only for developers; anyone else is sent back. */
export default function DevLabGate({ children }: { children: React.ReactNode }) {
  const allowed = useCanUseDevLab();
  const navigation = useNavigation();

  useEffect(() => {
    if (!allowed && navigation.canGoBack()) navigation.goBack();
  }, [allowed, navigation]);

  return allowed ? <>{children}</> : null;
}
