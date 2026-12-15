import { useState } from "react";
import { Field } from "./controls/Input";
import {
  validateConfirmPassphrase,
  validatePassphrase,
} from "../lib/validation";

export function PassFields({ prefix = "" }: { prefix?: string }) {
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");

  return (
    <>
      <Field
        name={`${prefix}pw`}
        label="Passphrase"
        type="password"
        value={passphrase}
        onChange={setPassphrase}
        minLength={8}
        autoComplete="new-password"
        validator={(value) => validatePassphrase(value)}
        hint="At least 8 characters. It encrypts the wallet file on this computer."
      />
      <Field
        name={`${prefix}pw2`}
        label="Confirm passphrase"
        type="password"
        value={confirmation}
        onChange={setConfirmation}
        minLength={8}
        autoComplete="new-password"
        validator={(value) => validateConfirmPassphrase(passphrase, value)}
      />
    </>
  );
}
