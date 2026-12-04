"use client";
import { setAccessUser } from "@/lib/permissions";
import { LogOut, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import {
  Button,
  Card,
  Field,
  Input,
  PasswordInput,
  LinkButton,
} from "@/components/ui";
import { UserInputError } from "@/lib/errors";
import { accountPhone } from "@/lib/phone";
import { getData, request } from "@/lib/api/client";
import { useSession } from "@/lib/api/hooks";
import type { Schema, Session } from "@/lib/api/types";
import { Failure, Form, Loading } from "./common";
export { destination } from "@/lib/api/session";
import { destination } from "@/lib/api/session";
export function Home() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.isSuccess) router.replace(destination(session.data));
  }, [session.isSuccess, session.data, router]);
  return session.isError ? (
    <Failure error={session.error} retry={() => session.refetch()} />
  ) : (
    <Loading fullscreen />
  );
}
export function Login() {
  const [password, setPassword] = useState("");
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  useEffect(() => {
    if (session.data) router.replace(destination(session.data));
  }, [session.data, router]);
  return (
    <AuthLayout
      title="Welcome to Golden Leaf"
      sub="Log in with your phone number and password."
    >
      <Card>
        <div className="p-5">
          <Form
            submit="Log in"
            onSubmit={async (data) => {
              const body: Schema<"LoginRequest"> = {
                phone: accountPhone(String(data.get("phone"))),
                password: String(data.get("password")),
              };
              const value = await getLogin(body);
              await client.cancelQueries();
              client.clear();
              setAccessUser({
                ...value.user,
                accessControl: value.accessControl,
                employeeAccessV2: value.features?.employeeAccessV2 === true,
                employeeAccessV3: value.features?.employeeAccessV3 === true,
              });
              client.setQueryData(["session"], value);
              router.replace(destination(value));
            }}
          >
            <Field
              label="Phone number"
              hint="For Indian numbers, +91 is optional."
            >
              <Input
                required
                name="phone"
                type="tel"
                autoComplete="username"
                placeholder="10-digit number or +91…"
              />
            </Field>
            <Field label="Password">
              <PasswordInput
                required
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby={
                  password.trim() !== password ? "password-spaces" : undefined
                }
              />
            </Field>
            {password.trim() !== password && (
              <p id="password-spaces" className="text-sm text-muted">
                There’s a space at the start or end of your password. Remove it
                if it was added by mistake.
              </p>
            )}
          </Form>
          <p className="mt-4 text-sm">
            New temporary worker?{" "}
            <Link className="font-semibold text-brand underline" href="/signup">
              Sign up
            </Link>
          </p>
        </div>
      </Card>
    </AuthLayout>
  );
}
async function getLogin(body: Schema<"LoginRequest">) {
  return (
    await request<{ data: Session }>("/auth/login", {
      method: "POST",
      body,
      public: true,
    })
  ).data;
}
export function Signup() {
  const [sent, setSent] = useState(false);
  return (
    <AuthLayout
      title="Sign up as a temporary worker"
      sub="Join the team. Your account will be reviewed before you start."
    >
      <Card>
        <div className="space-y-3 p-5">
          {sent ? (
            <>
              <p role="status">
                Your signup request has been received. An Owner or Manager must
                approve it before you can work.
              </p>
              <LinkButton variant="soft" href="/login">
                Go to login
                <ArrowRight size={18} aria-hidden="true" />
              </LinkButton>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                Approval stays valid until your account is deactivated.
              </p>
              <Form
                submit="Sign up"
                onSubmit={async (data) => {
                  const body: Schema<"TempSignupRequest"> = {
                    name: String(data.get("name")).trim(),
                    phone: accountPhone(String(data.get("phone"))),
                    password: String(data.get("password")),
                  };
                  await request("/auth/temp-signups", {
                    method: "POST",
                    body,
                    public: true,
                  });
                  setSent(true);
                }}
              >
                <Field label="Name">
                  <Input
                    name="name"
                    required
                    maxLength={120}
                    autoComplete="name"
                  />
                </Field>
                <Field label="Phone number">
                  <Input name="phone" required type="tel" autoComplete="tel" />
                </Field>
                <Field label="Choose a password" hint="12–128 characters">
                  <PasswordInput
                    label="Choose a password"
                    name="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                  />
                </Field>
              </Form>
              <Link
                href="/login"
                className="inline-block text-sm text-brand underline"
              >
                Already have an account? Log in
              </Link>
            </>
          )}
        </div>
      </Card>
    </AuthLayout>
  );
}
export function Logout({
  className,
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const client = useQueryClient();
  const router = useRouter();
  const [error, setError] = useState<unknown>(null);
  return (
    <>
      <Button
        variant="ghost"
        className={className}
        aria-label="Log out"
        successText="You’re logged out."
        loadingText="Logging out…"
        onClick={async () => {
          setError(null);
          try {
            await request("/auth/logout", { method: "POST" });
            await client.cancelQueries();
            client.clear();
            setAccessUser(undefined);
            client.setQueryData(["session"], null);
            router.replace("/login");
          } catch (error) {
            setError(error);
            throw error;
          }
        }}
      >
        <LogOut size={20} aria-hidden="true" />
        {!iconOnly && "Log out"}
      </Button>
      {error != null && <Failure error={error} />}
    </>
  );
}
export function Pending() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.isSuccess && session.data?.user.status !== "pending")
      router.replace(destination(session.data));
  }, [session.isSuccess, session.data, router]);
  return (
    <AuthLayout
      title="Approval pending"
      sub="Your place on the team is almost ready."
    >
      <Card>
        <div className="space-y-4 p-6">
          <p className="text-sm">
            Your account is waiting for approval. Check again after an Owner or
            Manager approves it.
          </p>
          <Button onClick={() => session.refetch()}>Check approval</Button>
          <Logout />
        </div>
      </Card>
    </AuthLayout>
  );
}
export function PasswordForm({ forced = false }: { forced?: boolean }) {
  const client = useQueryClient();
  const router = useRouter();
  return (
    <Form
      submit="Change password"
      onSubmit={async (data) => {
        if (data.get("newPassword") !== data.get("confirm"))
          throw new UserInputError(
            "The passwords don’t match. Enter the same new password in both boxes.",
          );
        const body: Schema<"ChangePasswordRequest"> = {
          currentPassword: String(data.get("currentPassword")),
          newPassword: String(data.get("newPassword")),
        };
        await request("/auth/password/change", { method: "POST", body });
        const session = await getData<Session>("/auth/session");
        await client.cancelQueries();
        client.clear();
        setAccessUser({
          ...session.user,
          accessControl: session.accessControl,
          employeeAccessV2: session.features?.employeeAccessV2 === true,
          employeeAccessV3: session.features?.employeeAccessV3 === true,
        });
        client.setQueryData(["session"], session);
        if (forced) router.replace(destination(session));
      }}
    >
      <Field label="Current password">
        <PasswordInput
          label="Current password"
          required
          name="currentPassword"
          autoComplete="current-password"
        />
      </Field>
      <Field label="New password" hint="12–128 characters">
        <PasswordInput
          label="New password"
          required
          minLength={12}
          maxLength={128}
          name="newPassword"
          autoComplete="new-password"
        />
      </Field>
      <Field label="Confirm new password">
        <PasswordInput
          label="Confirm new password"
          required
          name="confirm"
          autoComplete="new-password"
        />
      </Field>
    </Form>
  );
}
export function ChangePassword() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.isSuccess && !session.data) router.replace("/login");
  }, [session.isSuccess, session.data, router]);
  return (
    <AuthLayout
      title="Change your password"
      sub="Choose a new password to continue."
    >
      <Card>
        <div className="space-y-3 p-5">
          {session.data ? <PasswordForm forced /> : <Loading />}
          <Logout />
        </div>
      </Card>
    </AuthLayout>
  );
}
