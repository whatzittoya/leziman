"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Users, Folder, FileText, TrendingUp } from "lucide-react";
import { Breadcrumb } from "../components/Breadcrumb";

export default function AdminDashboard() {
  const users = useQuery(api.auth.listUsers);
  const areas = useQuery(api.areas.listAreas, {});
  const firstAreaId = areas?.[0]?._id;
  const sections = useQuery(
    api.sections.listSections,
    firstAreaId ? { areaId: firstAreaId as Id<"areas"> } : "skip"
  );

  const stats = [
    {
      name: "Total Users",
      value: users?.length || 0,
      icon: Users,
      bgColor: "bg-blue-100",
      textColor: "text-blue-600",
    },
    {
      name: "Total Areas",
      value: areas?.length || 0,
      icon: Folder,
      bgColor: "bg-green-100",
      textColor: "text-green-600",
    },
    {
      name: "Total Sections",
      value: sections?.length || 0,
      icon: FileText,
      bgColor: "bg-purple-100",
      textColor: "text-purple-600",
    },
    {
      name: "Compliance Rate",
      value: "92%",
      icon: TrendingUp,
      bgColor: "bg-orange-100",
      textColor: "text-orange-600",
    },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Dashboard" }]} />
      <div>
        <h1 className="text-3xl font-semibold text-black">
          Dashboard
        </h1>
        <p className="mt-2 text-zinc-600">
          Overview of LEZIMAN (Lembar Kerja Evaluasi ZI Mandiri)
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.name}
              className="bg-white p-6 rounded-lg border border-zinc-200"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-zinc-600">
                    {stat.name}
                  </p>
                  <p className="text-3xl font-bold text-black mt-2">
                    {stat.value}
                  </p>
                </div>
                <div
                  className={`${stat.bgColor} p-3 rounded-full ${stat.textColor}`}
                >
                  <Icon className="w-6 h-6" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className="bg-white p-6 rounded-lg border border-zinc-200">
        <h2 className="text-xl font-semibold mb-4 text-black">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <a
            href="/admin/users"
            className="block p-4 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold text-black">
                  Manage Users
                </h3>
                <p className="text-sm text-zinc-600">
                  Add, edit, or remove users
                </p>
              </div>
            </div>
          </a>

          <a
            href="/admin/areas"
            className="block p-4 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded">
                <Folder className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <h3 className="font-semibold text-black">
                  Manage Areas
                </h3>
                <p className="text-sm text-zinc-600">
                  Organize ZI areas
                </p>
              </div>
            </div>
          </a>

          <a
            href="/admin/indicators"
            className="block p-4 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 rounded">
                <FileText className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <h3 className="font-semibold text-black">
                  Manage Indicators
                </h3>
                <p className="text-sm text-zinc-600">
                  Import indicators from CSV
                </p>
              </div>
            </div>
          </a>
        </div>
      </div>

      {/* Areas Overview */}
      {areas && areas.length > 0 && (
        <div className="bg-white p-6 rounded-lg border border-zinc-200">
          <h2 className="text-xl font-semibold mb-4 text-black">
            Areas Overview
          </h2>
          <div className="space-y-2">
            {areas.map((area) => (
              <div
                key={area._id}
                className="flex items-center justify-between p-3 border border-zinc-200 rounded-lg"
              >
                <div>
                  <h3 className="font-medium text-black">
                    {area.name}
                  </h3>
                  <p className="text-sm text-zinc-600 uppercase">
                    {area.type}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
