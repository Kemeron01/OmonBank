package memory

import (
	"context"
	"strings"

	"github.com/Kemeron01/OmonBank/src/internal/modules/onboarding"
	"github.com/Kemeron01/OmonBank/src/internal/modules/staff"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type customerRepo struct {
	customers *table[int64, onboarding.Customer]
}

// create repository
func newCustomerRepo(db *DB) *customerRepo {
	return &customerRepo{customers: newTable[int64, onboarding.Customer](db)}
}

// create customer
func (r *customerRepo) CreateCustomer(ctx context.Context, c onboarding.Customer) (int64, error) {
	c.ID = r.customers.nextID(ctx)
	r.customers.put(ctx, c.ID, c)
	return c.ID, nil
}

// find customer
func (r *customerRepo) Customer(ctx context.Context, id int64) (onboarding.Customer, error) {
	return r.customers.get(ctx, id)
}

// update customer
func (r *customerRepo) UpdateCustomer(ctx context.Context, c onboarding.Customer) error {
	return r.customers.update(ctx, c.ID, c)
}

// list customers
func (r *customerRepo) Customers(ctx context.Context, f onboarding.CustomerFilter, p store.Page) ([]onboarding.Customer, int, error) {
	search := strings.ToLower(f.Search)
	rows, total := cut(r.customers.newest(ctx, func(c onboarding.Customer) bool {
		return (f.Status == "" || c.Status == f.Status) &&
			(f.RiskRating == "" || c.RiskRating != nil && *c.RiskRating == f.RiskRating) &&
			(strings.Contains(strings.ToLower(c.DisplayName()), search) || strings.Contains(c.Email, search))
	}), p)
	return rows, total, nil
}

type staffRepo struct {
	employees   *table[int64, staff.Employee]
	departments *table[int64, staff.Department]
}

// create repository
func newStaffRepo(db *DB) *staffRepo {
	return &staffRepo{employees: newTable[int64, staff.Employee](db), departments: newTable[int64, staff.Department](db)}
}

// create employee
func (r *staffRepo) CreateEmployee(ctx context.Context, e staff.Employee) (int64, error) {
	e.ID = r.employees.nextID(ctx)
	r.employees.put(ctx, e.ID, e)
	return e.ID, nil
}

// find employee
func (r *staffRepo) Employee(ctx context.Context, id int64) (staff.Employee, error) {
	return r.employees.get(ctx, id)
}

// update employee
func (r *staffRepo) UpdateEmployee(ctx context.Context, e staff.Employee) error {
	return r.employees.update(ctx, e.ID, e)
}

// list employees
func (r *staffRepo) Employees(ctx context.Context, d authn.Department, p store.Page) ([]staff.Employee, int, error) {
	rows, total := cut(r.employees.all(ctx, func(e staff.Employee) bool { return d == "" || e.Department == d }), p)
	return rows, total, nil
}

// list departments
func (r *staffRepo) Departments(ctx context.Context) ([]staff.Department, error) {
	return r.departments.all(ctx, nil), nil
}

// create department
func (r *staffRepo) CreateDepartment(ctx context.Context, d staff.Department) error {
	d.ID = r.departments.nextID(ctx)
	r.departments.put(ctx, d.ID, d)
	return nil
}
