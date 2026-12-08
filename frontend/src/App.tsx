import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import AppLayout from "@/components/AppLayout";
import Login from "@/pages/Login";
import Beranda from "@/pages/Beranda";
import BarangMasuk from "@/pages/BarangMasuk";
import BarangKeluar from "@/pages/BarangKeluar";
import Stok from "@/pages/Stok";
import Sumbangan from "@/pages/Sumbangan";
import Riwayat from "@/pages/Riwayat";
import Laporan from "@/pages/Laporan";
import Pengaturan from "@/pages/Pengaturan";
import MenuLainnya from "@/pages/MenuLainnya";
import AkunSaya from "@/pages/AkunSaya";
import DataOrang from "@/pages/DataOrang";
import Inventaris from "@/pages/Inventaris";

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<AppLayout />}>
          <Route path="/" element={<Beranda />} />
          <Route path="/barang-masuk" element={<BarangMasuk />} />
          <Route path="/barang-keluar" element={<BarangKeluar />} />
          <Route path="/stok" element={<Stok />} />
          <Route path="/sumbangan" element={<Sumbangan />} />
          <Route path="/riwayat" element={<Riwayat />} />
          <Route path="/laporan" element={<Laporan />} />
          <Route path="/pengaturan" element={<Pengaturan />} />
          <Route path="/inventaris" element={<Inventaris />} />
          <Route path="/data-oma" element={<DataOrang key="oma" entity="oma" title="Data Oma" singular="Oma" />} />
          <Route path="/data-pengurus" element={<DataOrang key="pengurus" entity="pengurus" title="Data Pengurus" singular="Pengurus" />} />
          <Route path="/data-karyawan" element={<DataOrang key="karyawan" entity="karyawan" title="Data Karyawan" singular="Karyawan" />} />
          <Route path="/akun" element={<AkunSaya />} />
          <Route path="/menu" element={<MenuLainnya />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors closeButton mobileOffset={{ bottom: 88 }} toastOptions={{ style: { fontSize: "16px", fontFamily: "'Plus Jakarta Sans Variable', sans-serif" } }} />
    </>
  );
}
