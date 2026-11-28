import type { ReactNode } from "react";
import type { Resource } from "@/lib/use-resource";
import { Button } from "./button";
import { Notice } from "./notice";

interface ResourceViewProps<T> {
  resource: Resource<T>;
  loadingMessage: string;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}

/** The shared loading and error states of a loaded view. */
export function ResourceView<T>({
  resource,
  loadingMessage,
  onRetry,
  children,
}: ResourceViewProps<T>) {
  if (resource.status === "loading") {
    return <Notice>{loadingMessage}</Notice>;
  }
  if (resource.status === "error") {
    return (
      <>
        <Notice tone="error">{resource.error.message}</Notice>
        <Button onClick={onRetry}>Try again</Button>
      </>
    );
  }
  return children(resource.data);
}
