import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ImportCatalogue } from "./ImportCatalogue";
import api from "../lib/api";

jest.mock("../lib/api", () => ({ __esModule: true, default: { post: jest.fn() } }));
const post = api.post as jest.Mock;
beforeEach(() => post.mockReset());

test("preview requires confirmation and submits only selected rows", async () => {
  post.mockResolvedValueOnce({ data: { products: [
    { name: "Mug", price: 349, stock: 8, category: "Drinkware" },
    { name: "Bottle", price: 699, stock: 24 },
  ], invalid: 0 } }).mockResolvedValueOnce({ data: { imported: 1, skipped: 0, total: 1 } });
  render(<MemoryRouter><ImportCatalogue /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Catalogue file"), { target: { files: [new File(["name,price\nMug,349"], "catalog.csv", { type: "text/csv" })] } });
  fireEvent.click(screen.getByRole("button", { name: "Preview products" }));
  await screen.findByDisplayValue("Mug");
  expect(post).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByLabelText("Select product 2"));
  fireEvent.change(screen.getByLabelText("Price 1"), { target: { value: "399" } });
  fireEvent.click(screen.getByRole("button", { name: "Import 1 product" }));
  await screen.findByText("Import complete");
  expect(post).toHaveBeenNthCalledWith(2, "/api/products/catalog/import", { products: [
    { name: "Mug", price: 399, stock: 8, category: "Drinkware", description: null, imageUrl: null },
  ] }, { timeout: 60000 });
});

test("optional photos use the existing product-upload endpoint before confirmation", async () => {
  post.mockResolvedValueOnce({ data: { products: [{ name: "Bag", price: 499, stock: 3 }], invalid: 0 } })
    .mockResolvedValueOnce({ data: { url: "https://media.hypnate.in/products/bag.jpg" } })
    .mockResolvedValueOnce({ data: { imported: 1, skipped: 0, total: 1 } });
  render(<MemoryRouter><ImportCatalogue /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Catalogue file"), { target: { files: [new File(["name,price\nBag,499"], "catalog.csv", { type: "text/csv" })] } });
  fireEvent.click(screen.getByRole("button", { name: "Preview products" }));
  await screen.findByDisplayValue("Bag");
  fireEvent.change(screen.getByLabelText("Image for product 1"), { target: { files: [new File(["image"], "bag.jpg", { type: "image/jpeg" })] } });
  expect(post).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Import 1 product" }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3));
  expect(post.mock.calls[1][0]).toBe("/api/products/upload?mode=cloud");
  expect(post.mock.calls[2][1].products[0].imageUrl).toBe("https://media.hypnate.in/products/bag.jpg");
  await screen.findByText("Import complete");
});

test("PDF photo suggestions preview and upload only after confirmation; optional repair is explicit", async () => {
  post.mockResolvedValueOnce({ data: { products: [{ name: "Bottle", price: 699, stock: 24 }], invalid: 0,
    photos: [{ id: "photo-1", page: 1, mimeType: "image/jpeg", base64: "/9j/" }], imageMatches: ["photo-1"] } })
    .mockResolvedValueOnce({ data: { url: "https://media.hypnate.in/products/bottle.jpg" } })
    .mockResolvedValueOnce({ data: { imported: 0, skipped: 0, updatedImages: 1, total: 1 } });
  render(<MemoryRouter><ImportCatalogue /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Catalogue file"), { target: { files: [new File(["PDF"], "catalog.pdf", { type: "application/pdf" })] } });
  fireEvent.click(screen.getByRole("button", { name: "Preview products" }));
  await screen.findByAltText("Suggested photo for Bottle");
  expect(post).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByLabelText(/Fill missing photos on matching existing products/));
  fireEvent.click(screen.getByRole("button", { name: "Import 1 product" }));
  await screen.findByText("Import complete");
  expect(post.mock.calls[1][0]).toBe("/api/products/upload?mode=cloud");
  expect(post.mock.calls[2][1]).toEqual({ fillMissingImages: true, products: [{ name: "Bottle", price: 699, stock: 24, category: null, description: null, imageUrl: "https://media.hypnate.in/products/bottle.jpg" }] });
});
