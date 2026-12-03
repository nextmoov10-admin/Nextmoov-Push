"use client";
import { useEffect } from "react";
import { captureAttrib } from "@/lib/attribution";

/** Keeps where the visitor came from (UTM, PERFMASTER id) on their first page. Shows nothing. */
export function AttributionCapture() {
  useEffect(() => {
    captureAttrib();
  }, []);
  return null;
}
