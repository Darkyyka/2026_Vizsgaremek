using Microsoft.EntityFrameworkCore;
using RescueApi.Models;

namespace RescueApi.Data;

public class RescueDbContext : DbContext
{
    public RescueDbContext(DbContextOptions<RescueDbContext> options) : base(options)
    {
    }

    public DbSet<Role> Roles => Set<Role>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Driver> Drivers => Set<Driver>();
    public DbSet<TowTruck> TowTrucks => Set<TowTruck>();
    public DbSet<ServiceType> ServiceTypes => Set<ServiceType>();
    public DbSet<RescueRequest> RescueRequests => Set<RescueRequest>();
    public DbSet<RequestStatusLog> RequestStatusLogs => Set<RequestStatusLog>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<CustomerReview> CustomerReviews => Set<CustomerReview>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Seed Roles
        modelBuilder.Entity<Role>().HasData(
            new Role { Id = 1, Name = "Admin", Description = "Rendszeradminisztrátor: flotta és sofőrök kezelése" },
            new Role { Id = 2, Name = "Dispatcher", Description = "Mentésirányító diszpécser" }
        );

        // Seed Users (admin / admin123 és diszpecser / rescue2026)
        modelBuilder.Entity<User>().HasData(
            new User
            {
                Id = 1,
                RoleId = 1,
                Username = "admin",
                PasswordHash = "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa82280f1a29e6f97",
                FullName = "Bognár Dávid (Admin)",
                Email = "admin@flashrescue.hu",
                Phone = "+36 70 675 1503",
                IsActive = true,
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new User
            {
                Id = 2,
                RoleId = 2,
                Username = "diszpecser",
                PasswordHash = "bf84fbc9da45e2c7a4ec2a66e4a83df6033320f83699b82bf9bfd7f766e63d3e",
                FullName = "Horváth Ádám (Diszpécser)",
                Email = "ugyelet.flashrescue@gmail.com",
                Phone = "+36 70 675 1503",
                IsActive = true,
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            }
        );

        // Seed ServiceTypes
        modelBuilder.Entity<ServiceType>().HasData(
            new ServiceType { Id = 1, Code = "FLATBED_TOW", Name = "Platós autómentés", Description = "Személyautók és furgonok lecsúszóplatós szállítása", BasePrice = 22000, KmPrice = 450, RequiresCrane = false, RequiresWinch = false },
            new ServiceType { Id = 2, Code = "WINCH_RESCUE", Name = "Árokból mentés & Csörlőzés", Description = "Hóban, árokban elakadt járművek mentése", BasePrice = 32000, KmPrice = 480, RequiresCrane = false, RequiresWinch = true },
            new ServiceType { Id = 3, Code = "CRANE_RESCUE", Name = "Futóműhibás / Darus mentés", Description = "Kitört kerék, mozgásképtelen futómű", BasePrice = 45000, KmPrice = 550, RequiresCrane = true, RequiresWinch = false },
            new ServiceType { Id = 4, Code = "ON_SITE_BATTERY", Name = "Helyszíni gyorssegély (Bikázás)", Description = "12V/24V booster azonnali indítás", BasePrice = 15000, KmPrice = 350, RequiresCrane = false, RequiresWinch = false },
            new ServiceType { Id = 5, Code = "ON_SITE_TIRE", Name = "Helyszíni kerékcsere (Defekt)", Description = "Pótkerék felszerelése a helyszínen", BasePrice = 16000, KmPrice = 350, RequiresCrane = false, RequiresWinch = false }
        );

        // Seed TowTrucks
        modelBuilder.Entity<TowTruck>().HasData(
            new TowTruck { Id = 1, PlateNumber = "RES-001", Model = "Mercedes-Benz Atego 1224", TruckType = "Hidraulikus platós", CapacityKg = 4500, ReadinessStatus = "Aktív", HasWinch = true, HasCrane = false, LastMaintenanceDate = new DateTime(2026, 3, 10) },
            new TowTruck { Id = 2, PlateNumber = "RES-002", Model = "Iveco Daily 70C18", TruckType = "Platós & Csörlős", CapacityKg = 3200, ReadinessStatus = "Aktív", HasWinch = true, HasCrane = false, LastMaintenanceDate = new DateTime(2026, 2, 15) },
            new TowTruck { Id = 3, PlateNumber = "RES-003", Model = "MAN TGL 12.250", TruckType = "Darus mentőautó", CapacityKg = 5000, ReadinessStatus = "Aktív", HasWinch = true, HasCrane = true, LastMaintenanceDate = new DateTime(2026, 1, 20) },
            new TowTruck { Id = 4, PlateNumber = "RES-004", Model = "Ford Transit Service 4x4", TruckType = "Helyszíni gyorssegély", CapacityKg = 1500, ReadinessStatus = "Karbantartás alatt", HasWinch = false, HasCrane = false, LastMaintenanceDate = new DateTime(2026, 4, 1) }
        );

        // Seed Drivers
        modelBuilder.Entity<Driver>().HasData(
            new Driver { Id = 1, FullName = "Kovács Péter", Phone = "+36 30 111 2233", LicenseNumber = "BA-992144", Status = "Mentésen", CurrentLat = 46.8417m, CurrentLng = 16.8416m, Notes = "Zalaegerszeg belváros" },
            new Driver { Id = 2, FullName = "Németh Zoltán", Phone = "+36 20 444 5566", LicenseNumber = "BB-551299", Status = "Szabad", CurrentLat = 46.4532m, CurrentLng = 16.9912m, Notes = "Nagykanizsa bázis" },
            new Driver { Id = 3, FullName = "Szabó Tamás", Phone = "+36 70 888 9900", LicenseNumber = "BC-883120", Status = "Szabadságon", CurrentLat = 46.7681m, CurrentLng = 17.2472m, Notes = "Keszthely térség" },
            new Driver { Id = 4, FullName = "Tóth Gábor", Phone = "+36 30 555 7788", LicenseNumber = "BD-331902", Status = "Betegállományban", CurrentLat = 46.7900m, CurrentLng = 17.1800m, Notes = "Hévíz körzet" }
        );

        // Seed Active Requests
        modelBuilder.Entity<RescueRequest>().HasData(
            new RescueRequest
            {
                Id = "REC-8241",
                ClientName = "Kovács Péter",
                ClientPhone = "+36 30 771 2233",
                ClientEmail = "kovacs.peter@gmail.com",
                VehicleType = "Személyautó",
                VehiclePlate = "ABC-123",
                ProblemTypeCode = "FLATBED_TOW",
                ProblemDescription = "Motorhiba az M7-esen, nem indul",
                PickupAddress = "M7 autópálya 172. km, Balatonszentgyörgy",
                PickupLat = 46.6854m,
                PickupLng = 17.2912m,
                DropoffAddress = "8900 Zalaegerszeg, Zrínyi Miklós u. 12.",
                EstimatedKm = 48,
                EstimatedCost = 43600,
                IsUrgent = true,
                Status = "OnWay",
                AssignedDriverId = 1,
                AssignedTruckId = 1,
                CreatedAt = new DateTime(2026, 4, 15, 8, 30, 0, DateTimeKind.Utc)
            },
            new RescueRequest
            {
                Id = "REC-9012",
                ClientName = "Nagy Anna",
                ClientPhone = "+36 70 882 1199",
                ClientEmail = "anna.nagy@freemail.hu",
                VehicleType = "SUV / Terepjáró",
                VehiclePlate = "AA-BB-456",
                ProblemTypeCode = "WINCH_RESCUE",
                ProblemDescription = "Hóban árokba csúszott a rézsűn",
                PickupAddress = "76-os főút, Hévíz elágazó",
                PickupLat = 46.7912m,
                PickupLng = 17.1854m,
                DropoffAddress = "8360 Keszthely, Csapás u. 4.",
                EstimatedKm = 12,
                EstimatedCost = 37760,
                IsUrgent = false,
                Status = "Pending",
                AssignedDriverId = null,
                AssignedTruckId = null,
                CreatedAt = new DateTime(2026, 4, 15, 9, 15, 0, DateTimeKind.Utc)
            }
        );
    }
}
