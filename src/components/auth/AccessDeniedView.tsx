import { YetiErrorView } from "@/components/errors/YetiErrorView";

export function AccessDeniedView() {
  return <YetiErrorView statusCode={403} />;
}
