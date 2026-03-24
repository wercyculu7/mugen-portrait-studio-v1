import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { StagingProvider } from "@/contexts/StagingContext";
import MugenHomePage from "./pages/MugenHomePage";
import PortraitGeneratorPage from "./pages/PortraitGeneratorPage";
import CharacterProcessorPage from "./pages/CharacterProcessorPage";
import StagingPage from "./pages/StagingPage";
import PsdExtractorPage from "./pages/PsdExtractorPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <ThemeProvider>
        <StagingProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<MugenHomePage />} />
                <Route path="/portrait-generator" element={<PortraitGeneratorPage />} />
                <Route path="/character-processor" element={<CharacterProcessorPage />} />
                <Route path="/staging" element={<StagingPage />} />
                <Route path="/psd-extractor" element={<PsdExtractorPage />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </StagingProvider>
      </ThemeProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
