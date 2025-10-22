"use client";

import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormField } from "./ui/form";
import {
  AIInput,
  AIInputModelSelect,
  AIInputModelSelectContent,
  AIInputModelSelectItem,
  AIInputModelSelectTrigger,
  AIInputModelSelectValue,
  AIInputSubmit,
  AIInputTextarea,
  AIInputToolbar,
  AIInputTools,
} from "./ui/ai/input";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { toast } from "sonner";
import { ArrowUpIcon, Loader2Icon } from "lucide-react";

const formSchema = z.object({
  message: z.string().min(1, "Message is required"),
});

type FormType = z.infer<typeof formSchema>;

export const ProjectForm = () => {
  const router = useRouter();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      message: "",
    },
  });

  const createProject = useMutation(
    trpc.projects.create.mutationOptions({
      onSuccess: (data) => {
        queryClient.invalidateQueries(trpc.projects.getMany.queryOptions());
        router.push(`/projects/${data.id}`);
      },
      onError: (error) => {
        toast.error(error.message);
        // if (error.data?.code === "UNAUTHORIZED") {
        //   clerk.openSignIn();
        // }
        if (error.data?.code === "TOO_MANY_REQUESTS") {
          router.push("/pricing");
        }
      },
    })
  );

  const isPending = createProject.isPending;
  const isButtonDisabled = isPending || !form.formState.isValid;

  const onSubmit = async (values: FormType) => {
    if (!values.message.trim()) return;

    await createProject.mutateAsync({
      value: values.message,
    });
  };

  return (
    <Form {...form}>
      <AIInput onSubmit={form.handleSubmit(onSubmit)}>
        <FormField
          control={form.control}
          name="message"
          render={({ field }) => (
            <AIInputTextarea
              {...field}
              placeholder="What do you want you build today?"
              className="dark:text-white shadow"
            />
          )}
        />
        <AIInputToolbar>
          <AIInputTools>
            <AIInputModelSelect defaultValue="mainnet">
              <AIInputModelSelectTrigger>
                <AIInputModelSelectValue placeholder="Select environment" />
              </AIInputModelSelectTrigger>
              <AIInputModelSelectContent>
                <AIInputModelSelectItem value="mainnet">
                  Mainnet
                </AIInputModelSelectItem>
                <AIInputModelSelectItem value="devnet">
                  Devnet
                </AIInputModelSelectItem>
              </AIInputModelSelectContent>
            </AIInputModelSelect>
          </AIInputTools>

          <AIInputSubmit
            status="ready"
            type="submit"
            size={"default"}
            variant={"outline"}
            className="dark:text-white cursor-pointer"
            disabled={isButtonDisabled}
          >
            {isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <ArrowUpIcon className="" />
            )}
            Submit
          </AIInputSubmit>
        </AIInputToolbar>
      </AIInput>
    </Form>
  );
};
