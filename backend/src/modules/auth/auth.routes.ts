import { Router } from "express";
import { validateBody } from "../../middleware/validate.middleware";
import { loginHandler, registerHandler } from "./auth.controller";
import { loginSchema, registerSchema } from "./auth.validation";

const authRouter = Router();

authRouter.post("/register", validateBody(registerSchema), registerHandler);
authRouter.post("/login", validateBody(loginSchema), loginHandler);

export default authRouter;
