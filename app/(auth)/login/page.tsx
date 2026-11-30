import { isDemoMode } from "@/lib/demo/config";
import { DemoAccountPicker } from "./DemoAccountPicker";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return isDemoMode() ? <DemoAccountPicker /> : <LoginForm />;
}
