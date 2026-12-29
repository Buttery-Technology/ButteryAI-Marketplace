import { Route, Routes, useParams } from "react-router-dom";
import { Flash } from "@/components/Flash/Flash";
import { Footer } from "@/components/Footer/Footer";
import { Header } from "@/components/Header/Header";
import { parseAtHandle } from "@/lib/routes";
import { HFModelDetail } from "@/pages/HFModelDetail/HFModelDetail";
import { Home } from "@/pages/Home/Home";
import { Me } from "@/pages/Me/Me";
import { ModelDetail } from "@/pages/ModelDetail/ModelDetail";
import { NotFound } from "@/pages/NotFound/NotFound";
import { Profile } from "@/pages/Profile/Profile";
import { EditListing } from "@/pages/Publish/EditListing";
import { Publish } from "@/pages/Publish/Publish";
import { Staff } from "@/pages/Staff/Staff";
import { SystemDetail } from "@/pages/SystemDetail/SystemDetail";

function AtHandle() {
  const handle = parseAtHandle(useParams().atHandle);
  return handle ? <Profile key={handle} handle={handle} /> : <NotFound />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/systems/:slug" element={<SystemDetail />} />
      <Route path="/systems/:slug/edit" element={<EditListing />} />
      <Route path="/models/hf/:owner/:repo" element={<HFModelDetail />} />
      <Route path="/models/:provider/*" element={<ModelDetail />} />
      <Route path="/publish" element={<Publish />} />
      <Route path="/me" element={<Me />} />
      <Route path="/staff" element={<Staff />} />
      <Route path="/:atHandle" element={<AtHandle />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <>
      <Header />
      <main id="main">
        <Flash />
        <AppRoutes />
      </main>
      <Footer />
    </>
  );
}
