import { text } from "@/lib/checkout-payload";

export function complaintPayload(formData: FormData) {
  return {
    product: text(formData.get("product")),
    reference: text(formData.get("reference")),
    name: text(formData.get("name")),
    email: text(formData.get("email")),
    phone: text(formData.get("phone")),
    address: text(formData.get("address")),
    description: text(formData.get("description")),
    remedy: text(formData.get("remedy")),
    extra_info: text(formData.get("extra_info")),
  };
}
