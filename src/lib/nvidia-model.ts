export function nvidiaModelOptions() {
  return {
    model: process.env.NVIDIA_MODEL?.trim() || "nvidia/nemotron-3.5-lightning-30b-a3b",
    chat_template_kwargs: { enable_thinking: false },
  };
}
