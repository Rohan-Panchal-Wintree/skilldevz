import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { isIP } from "node:net";

const envFile =
  process.env.NODE_ENV === "production" ? "../../.env.production" : "../.env";
dotenv.config({ path: fileURLToPath(new URL(envFile, import.meta.url)) });

const base = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  PUBLIC_URL: z.string().url().default("http://localhost:5173"),
  JUDGE0_URL: z.preprocess(
    (value) => value || undefined,
    z.string().url().optional(),
  ),
  JUDGE0_PYTHON_ID: z.preprocess(
    (value) => value || undefined,
    z.coerce.number().int().positive().optional(),
  ),
  JUDGE0_AUTH_TOKEN: z.string().optional(),
  PAYMENT_MODE: z
    .enum(["demo", "stripe", "transactworld", "disabled"])
    .optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  TW_ENVIRONMENT: z.enum(["sandbox", "live"]).default("sandbox"),
  TW_GATEWAY_ORIGIN: z.string().trim().optional(),
  TW_LIVE_URL: z.string().trim().optional(),
  TW_TEST_URL: z.string().trim().optional(),
  TW_QUERY_URL: z.string().trim().optional(),
  TW_CALLBACK_ORIGIN: z.string().trim().optional(),
  TW_TITLE: z.string().trim().max(80).optional(),
  TW_DESCRIPTION: z.string().trim().max(300).optional(),
  TW_PARTNER_NAME: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{1,64}$/)
    .default("Transactworld"),
  TW_PARTNER_ID: z.preprocess(
    (value) => value || undefined,
    z
      .string()
      .trim()
      .regex(/^\d{1,10}$/)
      .optional(),
  ),
  TW_TERMINAL_ID: z.preprocess(
    (value) => value || undefined,
    z
      .string()
      .trim()
      .regex(/^\d{1,10}$/)
      .optional(),
  ),
  TW_MERCHANT_USERNAME: z.string().trim().max(50).optional(),
  TW_STORE_LANGUAGE: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(["ENGLISH", "ENG"]))
    .default("ENG")
    .transform(() => "ENG"),
  TW_IP_ADDRESS: z.string().trim().optional(),
  TW_LIVE_MODE_ACTIVATION: z.enum(["Y", "N"]).default("Y"),
  TW_PAYMENT_MODE: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{1,16}$/)
    .default("CC"),
  TW_PAYMENT_BRAND: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{1,16}$/)
    .default("MC"),
  MEMBER_ID: z.string().trim().optional(),
  WORKING_KEY: z.string().trim().optional(),
  TW_AUTH_TOKEN: z
    .string()
    .trim()
    .max(8192)
    .regex(/^[A-Za-z0-9._~+/-]*=*$/)
    .optional(),
  SMTP_URL: z.preprocess(
    (value) => value || undefined,
    z.string().url().optional(),
  ),
  MAIL_FROM: z.preprocess(
    (value) => value || undefined,
    z.string().email().optional(),
  ),
  SUPPORT_EMAIL: z.preprocess(
    (value) => value || undefined,
    z.string().email().optional(),
  ),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});

export function loadConfig(env = process.env) {
  const values = { ...env };
  const hostname = values.SKILLPATH_DOMAIN || values.RENDER_EXTERNAL_HOSTNAME;
  if (values.NODE_ENV === "production" && hostname) {
    const domain = z.hostname().safeParse(hostname);
    if (!domain.success)
      throw new Error(
        "Set SKILLPATH_DOMAIN to the public hostname, such as learn.example.com.",
      );
    values.CLIENT_ORIGIN ||= "https://" + domain.data;
    values.PUBLIC_URL ||= "https://" + domain.data;
  }
  for (const name of [
    "MONGODB_URI",
    "JWT_SECRET",
    "JUDGE0_AUTH_TOKEN",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "WORKING_KEY",
    "TW_AUTH_TOKEN",
    "SMTP_URL",
  ]) {
    if (env[name + "_FILE"])
      values[name] = readFileSync(env[name + "_FILE"], "utf8").trim();
  }
  const result = base.safeParse(values);
  if (!result.success) {
    throw new Error(
      "Check these server configuration keys: " +
        result.error.issues.map((issue) => issue.path.join(".")).join(", "),
    );
  }
  const config = result.data;
  config.PAYMENT_MODE ??= config.NODE_ENV === "test" ? "demo" : "disabled";
  if (config.NODE_ENV !== "test" && config.PAYMENT_MODE === "demo") {
    throw new Error(
      "Choose transactworld, stripe or disabled for PAYMENT_MODE.",
    );
  }
  if (!!config.JUDGE0_URL !== !!config.JUDGE0_PYTHON_ID) {
    throw new Error(
      "Configure both JUDGE0_URL and JUDGE0_PYTHON_ID for live execution.",
    );
  }
  if (
    config.NODE_ENV === "production" &&
    config.JUDGE0_URL &&
    !config.JUDGE0_URL.startsWith("https://")
  ) {
    throw new Error("The production Judge0 connection must use HTTPS.");
  }
  const publicUrl = new URL(config.PUBLIC_URL);
  const clientUrl = new URL(config.CLIENT_ORIGIN);
  if (config.NODE_ENV === "production") {
    if (
      publicUrl.protocol !== "https:" ||
      clientUrl.origin !== publicUrl.origin ||
      publicUrl.href !== publicUrl.origin + "/"
    ) {
      throw new Error(
        "Set SKILLPATH_DOMAIN to your public hostname or provide matching HTTPS URLs in PUBLIC_URL and CLIENT_ORIGIN.",
      );
    }
  }
  if (
    config.PAYMENT_MODE === "stripe" &&
    (!/^(sk|rk)_(live|test)_/.test(config.STRIPE_SECRET_KEY ?? "") ||
      !config.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_"))
  ) {
    throw new Error(
      "Stripe mode requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.",
    );
  }
  if (config.PAYMENT_MODE === "transactworld") {
    const live = config.TW_ENVIRONMENT === "live";
    const gateways = live
      ? ["https://secure.transactworld.com", "https://secure.gozappay.com"]
      : ["https://sandbox.transactworld.com"];
    const checkoutKey = live ? "TW_LIVE_URL" : "TW_TEST_URL";
    const checkoutUrl = URL.parse(config[checkoutKey] || "");
    config.TW_GATEWAY_ORIGIN = (
      config.TW_GATEWAY_ORIGIN ||
      checkoutUrl?.origin ||
      ""
    ).replace(/\/$/, "");
    if (!gateways.includes(config.TW_GATEWAY_ORIGIN)) {
      throw new Error(
        "Set TW_GATEWAY_ORIGIN or " +
          checkoutKey +
          " to the gateway for TW_ENVIRONMENT.",
      );
    }
    config.TW_CHECKOUT_URL =
      config[checkoutKey] || config.TW_GATEWAY_ORIGIN + "/transaction/Checkout";
    if (
      config.TW_CHECKOUT_URL !==
      config.TW_GATEWAY_ORIGIN + "/transaction/Checkout"
    ) {
      throw new Error(
        checkoutKey +
          " must be the selected gateway’s /transaction/Checkout URL.",
      );
    }
    const inquiryUrl =
      config.TW_GATEWAY_ORIGIN + "/transactionServices/REST/v1/inquiry";
    config.TW_QUERY_URL ||= inquiryUrl;
    if (config.TW_QUERY_URL !== inquiryUrl)
      throw new Error(
        "TW_QUERY_URL must be the selected gateway’s Inquiry URL.",
      );
    if (live && config.TW_LIVE_MODE_ACTIVATION !== "Y") {
      config.TW_UNAVAILABLE_REASON = "Live checkout is paused.";
    } else if (
      !config.MEMBER_ID ||
      !config.WORKING_KEY ||
      /^(?:YOUR_(?:NEW_)?WORKING_KEY|REPLACE_WITH_YOUR_REAL_WORKING_KEY)$/i.test(
        config.WORKING_KEY,
      )
    ) {
      config.TW_UNAVAILABLE_REASON =
        "The payment gateway is missing its merchant credentials.";
    }
    config.TW_READY = !config.TW_UNAVAILABLE_REASON;
    config.TW_INQUIRY_ENABLED = Boolean(
      config.TW_AUTH_TOKEN ||
      (config.TW_PARTNER_ID && config.TW_MERCHANT_USERNAME) ||
      config.TW_GATEWAY_ORIGIN !== "https://secure.gozappay.com",
    );
    const callback = URL.parse(config.TW_CALLBACK_ORIGIN || publicUrl.origin);
    const publicCallback =
      config.NODE_ENV === "production" || (live && config.TW_READY);
    if (
      !callback ||
      callback.href !== callback.origin + "/" ||
      !["http:", "https:"].includes(callback.protocol) ||
      (publicCallback &&
        (callback.protocol !== "https:" ||
          !callback.hostname.includes(".") ||
          isIP(callback.hostname) ||
          /\.(?:localhost|local)$/i.test(callback.hostname)))
    ) {
      throw new Error(
        "Set TW_CALLBACK_ORIGIN to the public HTTPS API origin for Transactworld.",
      );
    }
    config.TW_CALLBACK_ORIGIN = callback.origin;
  }
  if (
    !!config.SMTP_URL !== !!config.MAIL_FROM ||
    (config.SMTP_URL && !/^smtps?:\/\//i.test(config.SMTP_URL))
  ) {
    throw new Error(
      "Configure SMTP_URL and MAIL_FROM together for password recovery.",
    );
  }
  config.CLIENT_ORIGIN = clientUrl.origin;
  config.PUBLIC_URL = publicUrl.origin;
  return config;
}
