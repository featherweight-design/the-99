import { G, app, both, done } from "./fx";
import NotFound from "../src/app/not-found";
both("NF", "/nope", () => <NotFound />, { d: { vh: 860 }, p: { vh: 844 } });
done();
