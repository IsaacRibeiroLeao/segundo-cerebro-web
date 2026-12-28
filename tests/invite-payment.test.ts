import {describe,expect,it} from "vitest";
import {firstInvitePayment, type InvitePayment} from "@/lib/invite-payment";
const rows=[{id:"A",cents:1490},{id:"B",cents:14900}];
const payment=(id:string,amount:number,date:string,status="approved"):InvitePayment=>({
  id,status,currency_id:"BRL",transaction_amount:amount,date_approved:date,
});
describe("first paid invite",()=>{
  it("uses the actual first approval, not the order of notifications",()=>{
    expect(firstInvitePayment(rows,[payment("A",14.90,"2026-12-02T00:00:00Z"),payment("B",149,"2026-12-01T00:00:00Z")]))
      .toMatchObject({payment_id:"B",valid:true});
  });
  it("never replaces a refunded first payment with a later approved one",()=>{
    expect(firstInvitePayment(rows,[{...payment("A",14.90,"2026-12-01T00:00:00Z"),transaction_amount_refunded:1},payment("B",149,"2026-12-02T00:00:00Z")]))
      .toMatchObject({payment_id:"A",valid:false});
  });
  it("fails closed on spoofed amount, missing approval date or incomplete history",()=>{
    expect(()=>firstInvitePayment(rows,[payment("A",1,"2026-12-01T00:00:00Z"),payment("B",149,"2026-12-02T00:00:00Z")])).toThrow();
    expect(()=>firstInvitePayment(rows,[payment("A",14.90,""),payment("B",149,"2026-12-02T00:00:00Z")])).toThrow();
    expect(()=>firstInvitePayment(rows,[])).toThrow();
  });
});
