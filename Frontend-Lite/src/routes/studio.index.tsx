import { createFileRoute } from "@tanstack/react-router";
import Index from "@/studio/pages/Index";

export const Route = createFileRoute("/studio/")({ component: Index });
