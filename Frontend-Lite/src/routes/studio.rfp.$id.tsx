import { createFileRoute } from "@tanstack/react-router";
import RfpWorkflow from "@/studio/pages/RfpWorkflow";

export const Route = createFileRoute("/studio/rfp/$id")({ component: RfpWorkflow });
